#:project ../server/server.csproj
#:property PublishAot=false

// Development only: the tests of the online building. They run on this computer only (127.0.0.1).
//   dotnet run online.cs -- rules     made-up games try everything that is allowed and that is not
//   dotnet run online.cs -- words <looks.js folder>   the word lists of the server and of the page are the same
//   dotnet run online.cs -- tap <port> <file>         a server, with a listener in front that writes down every message

using System.Net;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using AgentResidence.Online;

var bad = 0;
void Say(bool ok, string text) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {text}"); }

if (args is ["rules", ..]) await Rules();
else if (args is ["words", var folder]) Words(folder);
else if (args is ["wire", var log, .. var marked]) Traffic(log, marked);
else if (args is ["tap", var port, var file]) { await Tap(int.Parse(port), file); return 0; }
else { Console.WriteLine("rules | words <src folder> | wire <file> <marked words> | tap <port> <file>"); return 2; }
Console.WriteLine(bad == 0 ? "all checks passed" : $"{bad} checks failed");
return bad == 0 ? 0 : 1;

// ---------- a server on this computer ----------
static HttpListener Open(int port, Func<HttpListenerContext, Task> on)
{
    var http = new HttpListener(); http.Prefixes.Add($"http://127.0.0.1:{port}/residence/"); http.Start();
    _ = Task.Run(async () => { while (http.IsListening) { HttpListenerContext call; try { call = await http.GetContextAsync(); } catch { return; } _ = Task.Run(async () => { try { await on(call); } catch (Exception e) when (e is WebSocketException or HttpListenerException or IOException or OperationCanceledException or ObjectDisposedException) { } }); } });
    return http;
}

async Task Rules()
{
    const int port = 47711;
    using var hall = new Hall(new(Code: "cay-2026", Most: 12, PerAddress: 14, Salt: "test"));
    using var http = Open(port, async call => await hall.RunAsync((await call.AcceptWebSocketAsync(null)).WebSocket, call.Request.Headers["X-Test"] ?? "one", default));
    Fake New(string name, string company, string secret, string address = "one") => new(port, name, company, secret, address);

    // coming in
    await using var ada = New("Ada", "közcan", "a"); await ada.Hello(); Say(await ada.Wait("welcome") is not null, "a game comes in"); Say(await ada.Wait("place") is { } first && (string)first["to"]! == "plaza", "and starts in the square");
    await using (var wrong = New("Efe", "Kargo", "b", "two")) { await wrong.Hello(code: "yanlis"); Say((string?)(await wrong.Wait("no"))?["why"] == "code", "a wrong invitation code is refused"); }
    await using (var twin = New("Efe", "Koz Can", "b")) { await twin.Hello(); Say((string?)(await twin.Wait("no"))?["why"] == "name", "a company name that looks the same is refused"); }
    await using (var old = New("Efe", "Kargo", "b")) { await old.Hello(version: 9); Say((string?)(await old.Wait("no"))?["why"] == "version", "another version is refused"); }
    for (var i = 0; i < 5; i++) { await using var guess = New("Efe", "Kargo", "b", "three"); await guess.Hello(code: "x" + i); await guess.Wait("no"); }
    await using (var guess = New("Efe", "Kargo", "b", "three")) { await guess.Hello(); Say((string?)(await guess.Wait("no"))?["why"] == "code", "after five wrong codes even the right one waits"); }
    foreach (var name in new[] { "a", "Ada\u202EadA", "Ada\nB", "<b>Ada</b>", new string('x', 25), "\u200BAda", "  " }) Say(Wire.NameOf(name) is null, $"this name is refused: {JsonSerializer.Serialize(name)}");
    foreach (var name in new[] { "közcan", "Işıl & Oğuz", "R2-D2", "O'Neil Ltd.", "日本" }) Say(Wire.NameOf(name) == name, $"this name is fine: {name}");
    await using (var quiet = New("Efe", "Kargo", "b")) { await quiet.Send(new() { ["type"] = "go", ["to"] = "plaza", ["floor"] = 0 }); Say(await quiet.Closed(), "a game that does not say hello is closed"); }

    // meeting
    await using var bora = New("Bora", "Fırın", "b"); await bora.Hello(jokes: true); await bora.Wait("welcome");
    var seen = await ada.Wait("enter"); Say((string?)seen?["name"] == "Bora" && (string?)seen["company"] == "Fırın", "people in the square see each other"); var enter = await bora.Wait("enter"); Say((int?)enter?["id"] == ada.Id, "also the one who was there before");
    Say(!ada.All.Concat(bora.All).Any(t => t.Contains(ada.Secret) || t.Contains(bora.Secret) || t.Contains("cay-2026")), "nobody gets a secret or the code"); Say(bora.All.Any(t => t.Contains("közcan") && t.Contains("floors")), "the lift shows the company");
    await ada.Move(3, 4); var moves = await bora.Wait("moves"); Say((double?)moves?["list"]?[0]?["x"] == 3, "steps arrive");
    await ada.Raw("""{"type":"move","x":5,"y":0,"z":0,"turn":0,"pose":"stand","project":"gizli-proje"}"""); await bora.Until(t => t.Contains("\"x\":5")); Say(!bora.All.Any(t => t.Contains("gizli")), "a field that is not in the list does not come through");
    await ada.Raw("""{"type":"move","x":6,"y":0,"z":0,"turn":0,"pose":"gizli"}"""); await ada.Raw("""{"type":"code","text":"gizli"}"""); await ada.Raw("""{"type":"move","x":1e9,"y":0,"z":0,"turn":0,"pose":"stand"}"""); await ada.Move(1, 1); await bora.Until(t => t.Contains("\"x\":1,")); Say(!bora.All.Any(t => t.Contains("gizli") || t.Contains("\"x\":6")), "wrong words, unknown messages and wrong numbers are dropped");

    // doors
    await bora.Send(Go("floor", ada.Id)); await Task.Delay(250); Say(!ada.Has("knock") && !ada.Has("visit"), "from the square nobody jumps to a locked floor"); await bora.Send(Go("lift")); Say(await ada.Wait("leave") is not null, "who takes the lift leaves the square"); await bora.Send(Go("floor", ada.Id)); var knock = await ada.Wait("knock"); Say((int?)knock?["id"] == bora.Id && (bool)knock!["on"]!, "a locked door: the owner hears the knock"); Say(await bora.Wait("wait") is not null, "and the visitor waits");
    await ada.Send(Plan(bora.Id)); await Task.Delay(250); Say(!bora.Has("plan"), "a visitor at the door gets no plan of the floor");
    await ada.Send(new() { ["type"] = "answer", ["id"] = bora.Id, ["yes"] = false }); Say((string?)(await bora.Wait("no"))?["why"] == "answer", "the owner says no");
    await bora.Send(Go("floor", ada.Id)); await ada.Wait("knock"); await using var cem = New("Cem", "Depo", "c"); await cem.Hello(); await cem.Wait("welcome"); await cem.Send(new() { ["type"] = "answer", ["id"] = bora.Id, ["yes"] = true }); await Task.Delay(250); Say(!bora.Last("place", "floor"), "only the owner can open");
    await ada.Send(new() { ["type"] = "answer", ["id"] = bora.Id, ["yes"] = true }); Say(await bora.Until(_ => bora.Last("place", "floor")), "the owner says yes, the visitor is on the floor"); Say((int?)(await ada.Wait("visit"))?["id"] == bora.Id, "the owner hears it and sends the plan"); await ada.Send(Plan(bora.Id)); var plan = await bora.Wait("plan"); Say(plan is not null && plan["to"] is null, "the plan arrives"); await cem.Send(Plan(bora.Id)); await ada.Send(Crew()); Say(await bora.Wait("crew") is not null, "and the steps of the workers"); await Task.Delay(150); Say(!cem.Has("crew") && !cem.Has("plan"), "nobody outside gets them"); Say(bora.All.Count(t => t.StartsWith("{\"type\":\"plan\"")) == 1, "a plan from somebody else is dropped");

    { bool Goes(int desks, string desk) { var m = Plan(1); m["offices"]![0]!["desks"] = desks; m["workers"]![0]!["desk"] = desk; return Wire.Clean(Wire.Up, Encoding.UTF8.GetBytes(m.ToJsonString())) is { } clean && (int)clean["offices"]![0]!["desks"]! == desks && Wire.Clean(Wire.Down, Encoding.UTF8.GetBytes(m.ToJsonString())) is not null; }
      Say(Goes(8, "w8") && Goes(11, "w11") && !Goes(40, "w8") && !Goes(11, "w12"), "a bigger office goes with up to 11 worker desks, not more"); }

    // voice
    await ada.Send(Go("floor", ada.Id)); await bora.Wait("enter"); await ada.Move(0, 0); await bora.Move(2, 0); await cem.Move(0, 0); await Task.Delay(150); await ada.Voice([1, 2, 3]); Say(await bora.Heard(1) && bora.Voices[0].SequenceEqual(new byte[] { (byte)ada.Id, (byte)(ada.Id >> 8), 1, 2, 3 }), "voice arrives, with the number of the speaker"); Say(cem.Voices.Count == 0, "not in another place"); await bora.Move(20, 0); await Task.Delay(100); await ada.Voice([1]); await Task.Delay(200); Say(bora.Voices.Count == 1, "20 metres away nothing arrives");
    await bora.Move(2, 0); await bora.Send(new() { ["type"] = "mute", ["id"] = ada.Id, ["yes"] = true }); await Task.Delay(100); await ada.Voice([1]); await Task.Delay(200); Say(bora.Voices.Count == 1, "a muted person is not heard"); await bora.Send(new() { ["type"] = "mute", ["id"] = ada.Id, ["yes"] = false });

    // slaps
    await bora.Send(new() { ["type"] = "slap", ["id"] = ada.Id }); Say((string?)(await bora.Wait("no", 2))?["why"] == "jokes" && !ada.Has("slap"), "no slap without a yes from both"); await ada.Send(new() { ["type"] = "jokes", ["yes"] = true }); await bora.Move(9, 0); await Task.Delay(100); await bora.Send(new() { ["type"] = "slap", ["id"] = ada.Id }); await Task.Delay(200); Say(!ada.Has("slap"), "no slap from far away"); await bora.Move(1, 0); await Task.Delay(100); await bora.Send(new() { ["type"] = "slap", ["id"] = ada.Id }); Say(await ada.Wait("slap") is not null, "with a yes from both it works"); await bora.Send(new() { ["type"] = "slap", ["id"] = ada.Id }); await Task.Delay(200); Say(ada.All.Count(t => t.StartsWith("{\"type\":\"slap\"")) == 1, "the next one only after ten seconds");

    // kick, block
    await ada.Send(new() { ["type"] = "kick", ["id"] = bora.Id }); Say(await bora.Until(t => t.Contains("\"why\":\"kick\"")), "the owner sends a visitor out"); await bora.Send(Go("lift")); await bora.Send(Go("floor", ada.Id)); await Task.Delay(250); Say(!bora.Last("place", "floor") && bora.All[^1].Contains("wait"), "who cannot knock again for ten minutes"); await ada.Send(new() { ["type"] = "door", ["open"] = true }); await Task.Delay(100); await bora.Send(Go("floor", ada.Id)); await Task.Delay(200); Say(!bora.Last("place", "floor"), "also not through an open door");
    await cem.Send(Go("lift")); await cem.Send(Go("floor", ada.Id)); Say(await cem.Until(_ => cem.Last("place", "floor")), "others walk through an open door"); await ada.Send(new() { ["type"] = "block", ["id"] = cem.Id, ["yes"] = true }); Say(await cem.Until(t => t.Contains("\"why\":\"kick\"")), "a blocked person is out"); var list = cem.All.Last(t => t.StartsWith("{\"type\":\"floors\"")); Say(!list.Contains("közcan"), "and does not see the company any more"); await ada.Send(Go("plaza")); await Task.Delay(150); cem.Clear(); await ada.Move(1, 0); await cem.Move(1, 1); await ada.Voice([5]); await Task.Delay(300); Say(!cem.All.Any(t => t.Contains("moves")) && cem.Voices.Count == 0, "they do not see or hear each other in the square");
    var tag = (string)JsonNode.Parse(ada.All.First(t => t.StartsWith("{\"type\":\"enter\"") && t.Contains("Cem")))!["tag"]!; await cem.DisposeAsync(); await Task.Delay(150); await using (var again = New("Cemal", "Depo 2", "c")) { ada.Clear(); await again.Hello(); await again.Wait("welcome"); await Task.Delay(150); Say(!ada.Has("enter"), "a block works also with a new name"); await using var deniz = New("Deniz", "Liman", "d"); await deniz.Hello(blocked: [tag]); await deniz.Wait("welcome"); await Task.Delay(200); Say(!deniz.All.Any(t => t.Contains("Cemal")) && deniz.All.Any(t => t.Contains("Ada")), "and it can be brought from another day"); }

    // too much
    await using (var loud = New("Gürültü", "Gürültü", "e", "five")) { await loud.Hello(); await loud.Wait("welcome"); ada.Clear(); for (var i = 0; i < 300; i++) await loud.Move(i % 9, 1); await Task.Delay(400); Say(ada.All.Count(t => t.Contains("moves")) < 12, "300 steps at once make only a few messages for the others"); for (var i = 0; i < 900; i++) await loud.Send(new() { ["type"] = "door", ["open"] = i % 2 == 0 }); Say(await loud.Closed(), "a game that sends too much is closed"); }
    await using (var big = New("Büyük", "Büyük", "f", "five")) { await big.Hello(); await big.Wait("welcome"); await big.Raw(new string('x', 70_000)); Say(await big.Closed(), "a message that is too long closes the connection"); }
    await using (var big = New("Büyük", "Büyük", "f", "five")) { await big.Hello(); await big.Wait("welcome"); await big.Voice(new byte[3000]); Say(await big.Closed(), "too long voice too"); }
    var many = new List<Fake>(); for (var i = 0; i < 16; i++) { var f = New("Kişi" + i, "Şirket " + i, "m" + i, "six"); many.Add(f); await f.Hello(); } await Task.Delay(300); Say(hall.Count == 12, $"at most 12 people here ({hall.Count})"); Say(many.Any(f => f.All.Any(t => t.Contains("\"full\""))), "the others hear that it is full"); foreach (var f in many) await f.DisposeAsync(); await Task.Delay(300);
    // the end
    Say(hall.Ban(bora.Id) is not null && await bora.Closed(), "the person who runs the server can ban"); await using (var back = New("Bora", "Fırın", "b")) { await back.Hello(); Say((string?)(await back.Wait("no"))?["why"] == "banned", "and the ban stays"); }
    await using var eda = New("Eda", "Kule", "g"); await eda.Hello(); await eda.Wait("welcome"); await eda.Send(Go("lift")); await eda.Send(Go("floor", ada.Id)); await eda.Until(_ => eda.Last("place", "floor")); await ada.DisposeAsync(); Say(await eda.Until(t => t.Contains("\"why\":\"gone\"")), "when the owner leaves, the company is gone and visitors are in the square"); await Task.Delay(100); Say(!eda.All.Last(t => t.StartsWith("{\"type\":\"floors\"")).Contains("közcan"), "and the lift does not show it any more");
    Say(eda.All.Concat(bora.All).All(t => Wire.Clean(Wire.Down, Encoding.UTF8.GetBytes(t)) is { } clean && JsonNode.DeepEquals(clean, JsonNode.Parse(t))), "every message of the server is in the list, with nothing more");
}
static JsonObject Go(string to, int floor = 0) => new() { ["type"] = "go", ["to"] = to, ["floor"] = floor };
static JsonObject Plan(int to) => new() { ["type"] = "plan", ["to"] = to, ["offices"] = new JsonArray(new JsonObject { ["slot"] = 0, ["hidden"] = false, ["kind"] = "books", ["accent"] = "#112233" }), ["workers"] = new JsonArray(new JsonObject { ["n"] = 1, ["slot"] = 0, ["desk"] = "w1", ["look"] = Fake.Look() }), ["things"] = new JsonArray() };
static JsonObject Crew() => new() { ["type"] = "crew", ["list"] = new JsonArray(new JsonObject { ["n"] = 1, ["x"] = 1, ["z"] = 2, ["turn"] = 0, ["pose"] = "walk" }) };

// ---------- the same words on both sides ----------
void Words(string folder)
{
    string Read(string name) => File.ReadAllText(Path.Combine(folder, name));
    var about = Wire.Up["hello"].Concat(Wire.Up["plan"]).ToArray(); var source = File.ReadAllText(Path.Combine(folder, "../../server/Wire.cs"));
    string[] Server(string field) => [.. Regex.Matches(Regex.Match(source, $"Word\\(\"{field}\"((?:, \"[a-z0-9]+\")+)\\)").Groups[1].Value, "\"([a-z0-9]+)\"").Select(m => m.Groups[1].Value)];
    var looks = Read("looks.js"); looks = looks[..looks.IndexOf("const rgb")];
    foreach (var key in new[] { "gender", "mood", "hair", "hairColor", "skin", "eyes", "outfit", "color", "trousers", "beard" }) { var line = Regex.Match(looks, $"\\n  {key}: \\{{(.*)\\}},").Groups[1].Value; var words = Regex.Matches(line, @"(\w+): ['\[]").Select(m => m.Groups[1].Value).ToArray(); Say(words.Length > 1 && words.SequenceEqual(Server(key)), $"{key}: {words.Length} words"); }
    var things = Regex.Matches(Read("things.js"), @"\n  (\w+): \{ label: ").Select(m => m.Groups[1].Value).ToArray(); var mine = Regex.Matches(source, "Word\\(\"kind\"((?:, \"[a-z0-9]+\")+)\\)").Select(m => Regex.Matches(m.Groups[1].Value, "\"([a-z0-9]+)\"").Select(x => x.Groups[1].Value).ToArray()).ToArray(); Say(mine.Any(w => w.SequenceEqual(things)), $"things: {things.Length} words");
    var kinds = Regex.Matches(Read("office.js"), @"\n  (\w+): \{ label: ").Select(m => m.Groups[1].Value).ToArray(); Say(mine.Any(w => w.SequenceEqual(kinds)), $"offices: {kinds.Length} words");
}

// ---------- what really went over the network ----------
/// This list is written by hand and does not read Wire.cs, so a new field there makes this check fail.
void Traffic(string file, string[] marked)
{
    const string look = "gender height weight mood hair hairColor skin eyes outfit color trousers beard glasses seed";
    Dictionary<string, string> allowed = new()
    {
        ["up hello"] = "version name company look open jokes code secret blocked", ["up move"] = "x y z turn pose", ["up go"] = "to floor", ["up plan"] = "to offices workers things slot hidden kind accent floor desks n desk look color x y z turn",
        ["up crew"] = "list n x z turn pose", ["up answer"] = "id yes", ["up door"] = "open", ["up jokes"] = "yes", ["up kick"] = "id", ["up mute"] = "id yes", ["up block"] = "id yes", ["up slap"] = "id",
        ["down welcome"] = "id", ["down no"] = "why", ["down floors"] = "list id company number open people", ["down place"] = "to floor why", ["down enter"] = "id tag name company look jokes x y z turn pose", ["down jokes"] = "id yes", ["down leave"] = "id", ["down moves"] = "list id x y z turn pose",
        ["down wait"] = "floor", ["down knock"] = "id name company look on", ["down visit"] = "id", ["down plan"] = "offices workers things slot hidden kind accent floor desks n desk look color x y z turn", ["down crew"] = "list n x z turn pose", ["down slap"] = "from to",
    };
    var lines = File.ReadAllLines(file); var strange = new HashSet<string>(); var seen = new HashSet<string>(); int messages = 0, voice = 0;
    foreach (var line in lines)
    {
        var parts = line.Split(' ', 3); if (parts.Length < 3 || parts[1] is not ("up" or "down")) continue;
        if (!parts[2].StartsWith('{')) { voice++; continue; }
        messages++; var message = JsonNode.Parse(parts[2])!.AsObject(); var key = $"{parts[1]} {message["type"]}"; seen.Add(key);
        if (!allowed.TryGetValue(key, out var names)) { strange.Add(key); continue; }
        Walk(message, "", [.. names.Split(' '), "type"]);
        void Walk(JsonNode? node, string inside, string[] fields) { if (node is JsonArray list) foreach (var x in list) Walk(x, inside, fields); else if (node is JsonObject o) foreach (var (name, value) in o) { if (!(inside == "look" ? look.Split(' ') : fields).Contains(name)) strange.Add($"{key}: {name}"); Walk(value, name, fields); } }
    }
    Say(messages > 50 && seen.Count > 12, $"{messages} messages of {seen.Count} kinds and {voice} packets of voice were written down"); Say(strange.Count == 0, "only the fields of the list went over the network" + string.Concat(strange.Select(s => $" [{s}]")));
    var all = string.Join('\n', lines); var found = marked.Where(m => all.Contains(m, StringComparison.OrdinalIgnoreCase)).ToArray(); Say(marked.Length > 0 && found.Length == 0, $"none of the {marked.Length} marked words went over the network {string.Join(", ", found)}");
}

// ---------- a listener between the games and the server ----------
static async Task Tap(int port, string file)
{
    using var hall = new Hall(new()); var gate = new Lock(); var nth = 0; File.WriteAllText(file, "");
    void Note(string line) { lock (gate) File.AppendAllText(file, line + "\n"); }
    using var inner = Open(port + 1, async call => await hall.RunAsync((await call.AcceptWebSocketAsync(null)).WebSocket, "one", default));
    using var outer = Open(port, async call =>
    {
        var who = Interlocked.Increment(ref nth); using var game = (await call.AcceptWebSocketAsync(null)).WebSocket; Note($"{who} headers {string.Join("; ", call.Request.Headers.AllKeys.Select(k => k + ": " + call.Request.Headers[k]))}");
        using var server = new ClientWebSocket(); await server.ConnectAsync(new($"ws://127.0.0.1:{port + 1}/residence/"), default);
        async Task Copy(WebSocket from, WebSocket to, string way) { var buffer = new byte[100_000]; while (true) { var n = 0; ValueWebSocketReceiveResult got; do { got = await from.ReceiveAsync(buffer.AsMemory(n), default); n += got.Count; if (got.MessageType == WebSocketMessageType.Close) { await to.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, default); return; } } while (!got.EndOfMessage); Note(got.MessageType == WebSocketMessageType.Text ? $"{who} {way} {Encoding.UTF8.GetString(buffer, 0, n)}" : $"{who} {way} voice {n}"); await to.SendAsync(buffer.AsMemory(0, n), got.MessageType, true, default); } }
        await Task.WhenAny(Copy(game, server, "up"), Copy(server, game, "down")); await Task.Delay(300); game.Abort(); server.Abort(); Note($"{who} gone");
    });
    Console.WriteLine("ready"); while (await Console.In.ReadLineAsync() is { } line && line != "stop") { }
}

/// <summary>A made-up game.</summary>
sealed class Fake(int port, string name, string company, string secret, string address) : IAsyncDisposable
{
    readonly ClientWebSocket socket = new(); readonly Lock gate = new(); readonly List<string> all = []; readonly HashSet<string> read = []; int at; Task? reading; bool over;
    public readonly List<byte[]> Voices = []; public int Id; public string Secret => Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(secret)));
    public string[] All { get { lock (gate) return [.. all]; } }
    public void Clear() { lock (gate) { all.Clear(); Voices.Clear(); at = 0; } }
    public static JsonObject Look() => JsonNode.Parse("""{"gender":"kadin","height":165,"weight":60,"mood":"sakin","hair":"uzun","hairColor":"siyah","skin":"acik","eyes":"mavi","outfit":"kazak","color":"gri","beard":"yok","glasses":false,"seed":5}""")!.AsObject();
    async Task Open() { if (socket.State != WebSocketState.None) return; socket.Options.SetRequestHeader("X-Test", address); await socket.ConnectAsync(new($"ws://127.0.0.1:{port}/residence/"), default); reading = Read(); }
    async Task Read() { var buffer = new byte[100_000]; try { while (true) { var n = 0; ValueWebSocketReceiveResult got; do { got = await socket.ReceiveAsync(buffer.AsMemory(n), default); n += got.Count; } while (!got.EndOfMessage); if (got.MessageType == WebSocketMessageType.Close) break; lock (gate) if (got.MessageType == WebSocketMessageType.Binary) Voices.Add(buffer[..n]); else { var t = Encoding.UTF8.GetString(buffer, 0, n); all.Add(t); if (t.Contains("\"welcome\"")) Id = (int)JsonNode.Parse(t)!["id"]!; } } } catch (Exception e) when (e is WebSocketException or OperationCanceledException or ObjectDisposedException) { } over = true; }
    public async Task Hello(string code = "cay-2026", int version = Wire.Version, bool jokes = false, string[]? blocked = null) => await Send(new() { ["type"] = "hello", ["version"] = version, ["name"] = name, ["company"] = company, ["look"] = Look(), ["open"] = false, ["jokes"] = jokes, ["code"] = code, ["secret"] = Secret, ["blocked"] = new JsonArray([.. (blocked ?? []).Select(b => (JsonNode)b)]) });
    public Task Send(JsonObject m) => Raw(m.ToJsonString());
    public async Task Raw(string text) { await Open(); try { await socket.SendAsync(Encoding.UTF8.GetBytes(text), WebSocketMessageType.Text, true, default); } catch (Exception e) when (e is WebSocketException or OperationCanceledException) { over = true; } }
    public async Task Voice(byte[] sound) { try { await socket.SendAsync(sound, WebSocketMessageType.Binary, true, default); } catch (Exception e) when (e is WebSocketException or OperationCanceledException) { over = true; } }
    public Task Move(double x, double z) => Send(new() { ["type"] = "move", ["x"] = x, ["y"] = 0, ["z"] = z, ["turn"] = 0, ["pose"] = "walk" });
    static bool Is(string text, string type) => text.StartsWith($"{{\"type\":\"{type}\"");
    public bool Has(string type) => All.Any(t => Is(t, type));
    public bool Last(string type, string to) => All.LastOrDefault(t => Is(t, type))?.Contains($"\"to\":\"{to}\"") == true;
    /// <summary>The next message of this kind that was not read before.</summary>
    public async Task<JsonObject?> Wait(string type, double seconds = 2) { for (var i = 0; i < seconds * 50; i++) { lock (gate) for (var q = 0; q < all.Count; q++) if (Is(all[q], type) && read.Add(at + ":" + q + type + all[q].GetHashCode())) return JsonNode.Parse(all[q])!.AsObject(); await Task.Delay(20); } return null; }
    public async Task<bool> Until(Func<string, bool> test) { for (var i = 0; i < 100; i++) { if (All.Any(test)) return true; await Task.Delay(20); } return false; }
    public async Task<bool> Heard(int n) { for (var i = 0; i < 100; i++) { lock (gate) if (Voices.Count >= n) return true; await Task.Delay(20); } return false; }
    public async Task<bool> Closed() { for (var i = 0; i < 150; i++) { if (over || socket.State is WebSocketState.Closed or WebSocketState.Aborted) return true; await Task.Delay(20); } return false; }
    public async ValueTask DisposeAsync() { try { if (socket.State == WebSocketState.Open) await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, null, default); } catch (WebSocketException) { } if (reading is not null) await Task.WhenAny(reading, Task.Delay(500)); socket.Dispose(); }
}
