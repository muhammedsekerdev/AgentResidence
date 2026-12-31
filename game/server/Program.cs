using System.Net;
using System.Security.Cryptography;
using AgentResidence.Online;

// The server of the online startup center. Nobody's name, place or voice is written to a file.
//   server [--port 47620] [--listen 127.0.0.1] [--code <invitation code>] [--most 64] [--folder .] [--proxy]
// --proxy: another program (for example Caddy) stands in front, makes the encryption, and says the address of the person.
string? Value(string name) => Array.IndexOf(args, name) is >= 0 and var i && i + 1 < args.Length ? args[i + 1] : null;
var folder = Value("--folder") ?? AppContext.BaseDirectory; Directory.CreateDirectory(folder);
string saltFile = Path.Combine(folder, "salt.txt"), bannedFile = Path.Combine(folder, "banned.txt");
if (!File.Exists(saltFile)) File.WriteAllText(saltFile, RandomNumberGenerator.GetHexString(64, true));
using var hall = new Hall(new(Value("--code") ?? "", int.Parse(Value("--most") ?? "64"), Salt: File.ReadAllText(saltFile).Trim(), Banned: File.Exists(bannedFile) ? File.ReadAllLines(bannedFile) : null));

var builder = WebApplication.CreateSlimBuilder();
builder.Logging.SetMinimumLevel(LogLevel.Warning);
builder.WebHost.ConfigureKestrel(o => { o.Listen(IPAddress.Parse(Value("--listen") ?? "127.0.0.1"), int.Parse(Value("--port") ?? "47620")); o.Limits.MaxConcurrentUpgradedConnections = 200; o.AddServerHeader = false; });
var app = builder.Build();
app.UseWebSockets(new() { KeepAliveInterval = TimeSpan.FromSeconds(15), KeepAliveTimeout = TimeSpan.FromSeconds(20) });
app.Map("/residence", async (HttpContext call) =>
{
    // Only the game connects here. A web page would send an Origin.
    if (!call.WebSockets.IsWebSocketRequest || call.Request.Headers.Origin.Count > 0) { call.Response.StatusCode = 400; return; }
    var address = args.Contains("--proxy") && call.Request.Headers["X-Forwarded-For"].LastOrDefault() is { } sent ? sent.Split(',')[^1].Trim() : call.Connection.RemoteIpAddress?.ToString() ?? "";
    await hall.RunAsync(await call.WebSockets.AcceptWebSocketAsync(), address, app.Lifetime.ApplicationStopping);
});
await app.StartAsync();
Console.WriteLine($"The building is open at {string.Join(", ", app.Urls)}. Commands: people, ban <number>, stop");
_ = Task.Run(async () =>
{
    while (await Console.In.ReadLineAsync() is { } line)
        if (line == "people") foreach (var (id, _, name, company) in hall.Who()) Console.WriteLine($"{id}: {name} · {company}");
        else if (line.StartsWith("ban ") && int.TryParse(line[4..], out var id) && hall.Ban(id) is { } tag) { File.AppendAllText(bannedFile, tag + "\n"); Console.WriteLine("done"); }
        else if (line == "stop") app.Lifetime.StopApplication();
});
await app.WaitForShutdownAsync();
