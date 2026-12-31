#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false

// A small test. It starts the installed `claude` program in a made-up project
// and checks that we can talk to it, see its state, and answer its requests.
// Run: dotnet run connection.cs -- <empty test folder>

using System.Diagnostics;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

var project = Path.GetFullPath(args.Length > 0 ? args[0] : throw new("Give an empty test folder."));
Directory.CreateDirectory(project);
if (Directory.EnumerateFileSystemEntries(project).Any()) throw new("The test folder must be empty.");

var clock = Stopwatch.StartNew();
var results = new List<(string Name, bool Ok)>();
void Say(string text) => Console.WriteLine($"{clock.Elapsed.TotalSeconds,5:0.0}s  {text}");
void Check(string name, bool ok) { results.Add((name, ok)); Say($"{(ok ? "PASS" : "FAIL")}  {name}"); }

// 1. The approval desk: a tiny MCP server. Only this computer, random port, random key.
var key = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
var requests = new List<(string Tool, JsonObject Input)>();
string? waitingFor = null;

var builder = WebApplication.CreateSlimBuilder();
builder.Logging.ClearProviders();
builder.WebHost.UseUrls("http://127.0.0.1:0");
var web = builder.Build();
web.MapGet("/mcp", () => Results.StatusCode(405));
web.MapPost("/mcp", async (HttpRequest http) =>
{
    if (http.Headers.Authorization != $"Bearer {key}") return Results.Unauthorized();
    var call = (await JsonNode.ParseAsync(http.Body))!.AsObject();
    if (call["id"] is not { } id) return Results.StatusCode(202);
    JsonNode? result = (string?)call["method"] switch
    {
        "initialize" => new JsonObject
        {
            ["protocolVersion"] = call["params"]!["protocolVersion"]!.DeepClone(),
            ["capabilities"] = new JsonObject { ["tools"] = new JsonObject() },
            ["serverInfo"] = new JsonObject { ["name"] = "desk", ["version"] = "0.0.1" },
        },
        "tools/list" => new JsonObject
        {
            ["tools"] = new JsonArray(new JsonObject
            {
                ["name"] = "ask",
                ["description"] = "Ask the person at the desk.",
                ["inputSchema"] = new JsonObject { ["type"] = "object", ["additionalProperties"] = true },
            }),
        },
        "tools/call" => new JsonObject
        {
            ["content"] = new JsonArray(new JsonObject
            {
                ["type"] = "text",
                ["text"] = (await AnswerAsPerson(call["params"]!["arguments"]!.AsObject())).ToJsonString(),
            }),
        },
        _ => new JsonObject(),
    };
    return Results.Text(new JsonObject { ["jsonrpc"] = "2.0", ["id"] = id.DeepClone(), ["result"] = result }.ToJsonString(), "application/json");
});
await web.StartAsync();
var address = web.Urls.First();

// In the real app a person decides. Here the test plays that person.
async Task<JsonObject> AnswerAsPerson(JsonObject request)
{
    var tool = (string)request["tool_name"]!;
    var input = request["input"]!.DeepClone().AsObject();
    requests.Add((tool, input));
    Say($"ASKS  {tool}: {input.ToJsonString()}");
    if (tool == "Write")
    {
        await Task.Delay(5000); // the list may need a moment to say "waiting"
        waitingFor = await StatusFromOutside();
        return new() { ["behavior"] = "allow", ["updatedInput"] = input };
    }
    if (tool == "AskUserQuestion")
    {
        input["answers"] = new JsonObject { [(string)input["questions"]![0]!["question"]!] = "Blue" };
        return new() { ["behavior"] = "allow", ["updatedInput"] = input };
    }
    return new() { ["behavior"] = "deny", ["message"] = "The person said no." };
}

// 2. The supported way to see sessions from outside.
async Task<string?> StatusFromOutside()
{
    using var list = Start(["agents", "--json", "--all"], redirectInput: false);
    var all = JsonNode.Parse(await list.StandardOutput.ReadToEndAsync())!.AsArray();
    var ours = all.FirstOrDefault(s => string.Equals((string?)s!["cwd"], project, StringComparison.OrdinalIgnoreCase));
    Say($"SEEN  {(ours is null ? "not in the list" : $"{ours["kind"]}, {ours["status"]}, {ours["waitingFor"]}")}");
    return ours is null ? null : $"{ours["status"]}";
}

Process Start(string[] arguments, bool redirectInput = true)
{
    var info = new ProcessStartInfo("claude", arguments)
    {
        WorkingDirectory = project, RedirectStandardInput = redirectInput,
        RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true,
        StandardOutputEncoding = System.Text.Encoding.UTF8,
    };
    // The test itself can run inside another agent. Do not pass that agent's settings on.
    foreach (var name in info.Environment.Keys.Where(k => k.StartsWith("CLAUDE") || k == "ANTHROPIC_BASE_URL").ToList())
        info.Environment.Remove(name);
    info.Environment["DESK_KEY"] = key;
    return Process.Start(info)!;
}

// 3. One worker: one long-lived process. No permission check is turned off.
var desk = new JsonObject
{
    ["mcpServers"] = new JsonObject
    {
        ["desk"] = new JsonObject
        {
            ["type"] = "http", ["url"] = $"{address}/mcp",
            ["headers"] = new JsonObject { ["Authorization"] = "Bearer ${DESK_KEY}" },
        },
    },
};
string[] workerArguments = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", "haiku", "--permission-mode", "manual", "--setting-sources", "project",
    "--strict-mcp-config", "--mcp-config", desk.ToJsonString(),
    "--permission-prompt-tool", "mcp__desk__ask",
];
var worker = Start(workerArguments);
string? session = null;

void GoHome()
{
    worker.StandardInput.Close();
    if (!worker.WaitForExit(8000)) worker.Kill(entireProcessTree: true); // only our own process
}

async Task<string> Tell(string prompt)
{
    Say($"BOSS  {prompt}");
    await worker.StandardInput.WriteLineAsync(new JsonObject
    {
        ["type"] = "user",
        ["message"] = new JsonObject { ["role"] = "user", ["content"] = prompt },
    }.ToJsonString());
    await worker.StandardInput.FlushAsync();
    using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(60));
    while (await worker.StandardOutput.ReadLineAsync(limit.Token) is { } line)
    {
        var message = JsonNode.Parse(line)!;
        session ??= (string?)message["session_id"];
        if ((string?)message["type"] != "result") continue;
        Say($"SAYS  {message["result"]}");
        return (string?)message["result"] ?? "";
    }
    throw new("The worker stopped early.");
}

try
{
    var file = Path.Combine(project, "hello.txt");
    await Tell("Use the Write tool to create hello.txt with the text Merhaba. Then say done.");
    Check("A request comes to the desk and yes works", requests.Any(r => r.Tool == "Write") && File.Exists(file));
    Check("The worker is visible from outside while it waits", waitingFor is not null);

    await Tell("Delete hello.txt with one shell command. If it is refused, do not try again.");
    Check("No keeps the file", File.Exists(file) && requests.Any(r => r.Tool is "Bash" or "PowerShell"));

    var answer = await Tell("Ask me with the AskUserQuestion tool: red or blue? Then reply with only my choice.");
    Check("A question comes to the desk and the answer goes back", answer.Contains("blue", StringComparison.OrdinalIgnoreCase));

    // Close the game, open it the next day: the worker still knows the talk.
    GoHome();
    worker = Start([.. workerArguments, "--resume", session!]);
    var memory = await Tell("Which color did I choose? Reply with only the color.");
    Check("A closed worker comes back with its memory", memory.Contains("blue", StringComparison.OrdinalIgnoreCase));
}
catch (Exception error) { Check($"No error ({error.Message})", false); }
finally
{
    GoHome();
    await web.StopAsync();
}
Console.WriteLine($"\n{results.Count(r => r.Ok)}/{results.Count} passed");
return results.All(r => r.Ok) ? 0 : 1;
