using System.Net;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.Channels;
using AgentResidence.Online;

namespace AgentResidence;

/// <summary>
/// The only part of the program that talks to the online building. The page gives it a wish, and it sends only
/// the messages and the fields of <see cref="Wire"/>. It connects to nothing before the person presses "connect".
/// </summary>
sealed class OnlineLink(string folder, Action<object> tell) : IDisposable
{
    public const int LocalPort = 47620;
    readonly Lock gate = new();
    ClientWebSocket? socket;
    Channel<(byte[] Data, bool Voice)>? mail;
    CancellationTokenSource stop = new();
    LocalHall? local;

    /// <summary>message: { act: connect | send | voice | leave, ... }</summary>
    public void Hear(JsonElement message)
    {
        switch (message.GetProperty("act").GetString())
        {
            case "connect": _ = ConnectAsync(message); break;
            case "send": Post(message.GetProperty("data")); break;
            case "voice": if (message.GetProperty("data").GetBytesFromBase64() is { Length: > 0 and <= Wire.MostVoice } sound) mail?.Writer.TryWrite((sound, true)); break;
            case "leave": Leave(); break;
        }
    }
    void Post(JsonElement data)
    {
        if (Wire.Clean(Wire.Up, data) is { } clean) mail?.Writer.TryWrite((Wire.Bytes(clean), false));
        else tell(new { online = new { type = "refused", what = data.TryGetProperty("type", out var type) ? type.ToString() : "" } });
    }
    void Leave() { lock (gate) { stop.Cancel(); stop = new(); mail = null; } }

    async Task ConnectAsync(JsonElement message)
    {
        Leave(); var end = stop.Token; var socket = new ClientWebSocket(); this.socket = socket; string why = "gone";
        try
        {
            var here = message.GetProperty("local").GetBoolean();
            if (here) local = LocalHall.Open(folder) ?? local; // a second game on this computer finds the first one
            if (Address(here ? $"127.0.0.1:{LocalPort}" : message.GetProperty("address").GetString() ?? "") is not { } address) { why = "address"; return; }
            var hello = JsonNode.Parse(message.GetProperty("hello").GetRawText())!.AsObject();
            hello["type"] = "hello"; hello["version"] = Wire.Version; hello["secret"] = Secret();
            if (Wire.Clean(Wire.Up, JsonSerializer.SerializeToElement(hello)) is not { } clean) { why = "form"; return; }
            socket.Options.KeepAliveInterval = TimeSpan.FromSeconds(15); socket.Options.KeepAliveTimeout = TimeSpan.FromSeconds(20);
            using (var hurry = CancellationTokenSource.CreateLinkedTokenSource(end)) { hurry.CancelAfter(8000); try { await socket.ConnectAsync(address, hurry.Token); } catch (Exception e) when (e is WebSocketException or OperationCanceledException) { why = "unreachable"; return; } }
            var box = Channel.CreateBounded<(byte[], bool)>(new BoundedChannelOptions(300) { SingleReader = true, FullMode = BoundedChannelFullMode.DropOldest }); box.Writer.TryWrite((Wire.Bytes(clean), false)); lock (gate) { if (end.IsCancellationRequested) return; mail = box; }
            var writing = WriteAsync(socket, box, end);
            await ReadAsync(socket, end); box.Writer.TryComplete(); await writing;
        }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or IOException or ObjectDisposedException or JsonException) { }
        finally
        {
            socket.Dispose(); if (this.socket == socket) { mail = null; tell(new { online = new { type = "off", why = end.IsCancellationRequested ? "left" : why } }); }
        }
    }
    static async Task WriteAsync(ClientWebSocket socket, Channel<(byte[] Data, bool Voice)> box, CancellationToken end)
    {
        try { await foreach (var (data, voice) in box.Reader.ReadAllAsync(end)) await socket.SendAsync(data, voice ? WebSocketMessageType.Binary : WebSocketMessageType.Text, true, end); }
        catch (Exception e) when (e is WebSocketException or OperationCanceledException or ObjectDisposedException or InvalidOperationException) { }
    }
    /// <summary>The server is not trusted: every message is built again from the list before the page sees it.</summary>
    async Task ReadAsync(ClientWebSocket socket, CancellationToken end)
    {
        var buffer = new byte[Wire.MostPlan * 2];
        while (socket.State == WebSocketState.Open)
        {
            var size = 0; ValueWebSocketReceiveResult got;
            do { if (size == buffer.Length) return; got = await socket.ReceiveAsync(buffer.AsMemory(size), end); size += got.Count; } while (!got.EndOfMessage);
            if (got.MessageType == WebSocketMessageType.Close) return;
            if (got.MessageType == WebSocketMessageType.Binary) { if (size is > 2 and <= Wire.MostVoice + 2) tell(new { voice = buffer[0] | buffer[1] << 8, data = Convert.ToBase64String(buffer, 2, size - 2) }); }
            else if (Wire.Clean(Wire.Down, buffer.AsMemory(0, size)) is { } message) tell(new { online = message });
        }
    }

    /// <summary>Only encrypted connections, except on this computer.</summary>
    public static Uri? Address(string text)
    {
        text = text.Trim(); if (text.Contains("://")) { if (!text.StartsWith("wss://") && !text.StartsWith("https://")) return null; text = text[(text.IndexOf("://") + 3)..]; }
        if (!Uri.TryCreate("wss://" + text, UriKind.Absolute, out var uri) || uri.UserInfo.Length > 0 || uri.Host.Length == 0) return null;
        return new UriBuilder(uri.Host is "127.0.0.1" or "localhost" ? "ws" : "wss", uri.Host, uri.IsDefaultPort ? uri.Host is "127.0.0.1" or "localhost" ? LocalPort : 443 : uri.Port, "/residence/").Uri;
    }
    /// <summary>A random number that belongs to this computer. The server makes another number from it, so that a block works tomorrow too.</summary>
    string Secret()
    {
        var file = Path.Combine(folder, "online.key"); Directory.CreateDirectory(folder);
        if (File.Exists(file) && File.ReadAllText(file).Trim() is { Length: 64 } old) return old;
        var secret = RandomNumberGenerator.GetHexString(64, true); File.WriteAllText(file, secret); return secret;
    }
    public void Dispose() { Leave(); local?.Dispose(); }
}

/// <summary>The same building inside this program, only for this computer.</summary>
sealed class LocalHall : IDisposable
{
    readonly HttpListener http = new();
    readonly Hall hall;
    static LocalHall? open;
    LocalHall(string salt) => hall = new Hall(new(Salt: salt));

    /// <summary>Null when the building is open already, here or in another window.</summary>
    public static LocalHall? Open(string folder)
    {
        if (open is not null) return null;
        var file = Path.Combine(folder, "online.salt"); Directory.CreateDirectory(folder); if (!File.Exists(file)) File.WriteAllText(file, RandomNumberGenerator.GetHexString(64, true));
        var fresh = new LocalHall(File.ReadAllText(file));
        fresh.http.Prefixes.Add($"http://127.0.0.1:{OnlineLink.LocalPort}/residence/");
        try { fresh.http.Start(); } catch (HttpListenerException) { fresh.hall.Dispose(); return null; }
        _ = Task.Run(fresh.ListenAsync); return open = fresh;
    }
    async Task ListenAsync()
    {
        while (true)
        {
            HttpListenerContext call; try { call = await http.GetContextAsync(); } catch (Exception e) when (e is HttpListenerException or ObjectDisposedException or InvalidOperationException) { return; }
            // a web page in a browser on this computer would send an Origin
            if (!call.Request.IsWebSocketRequest || call.Request.Headers["Origin"] is not null || !call.Request.IsLocal) { call.Response.StatusCode = 400; call.Response.Close(); continue; }
            _ = Task.Run(async () => { try { await hall.RunAsync((await call.AcceptWebSocketAsync(null)).WebSocket, "here", default); } catch (Exception e) when (e is WebSocketException or HttpListenerException or IOException or ObjectDisposedException or OperationCanceledException) { } });
        }
    }
    public void Dispose() { open = null; http.Close(); hall.Dispose(); }
}
