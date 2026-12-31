#:property PublishAot=false
#:property AssemblyName=claude

// Development only: this program pretends to be `claude`, so that the tests of the game cost nothing.
// It understands a few words in the message and asks the desk of the game, in the same way as the real one.
// Build: dotnet build pretend.cs -o <folder>. Then start the game with --claude <folder>\claude.exe

using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

Console.InputEncoding = Console.OutputEncoding = new UTF8Encoding(false);
if (args is ["auth", ..]) { Console.WriteLine("""{"loggedIn":true}"""); return 0; }
string? Value(string name) => Array.IndexOf(args, name) is >= 0 and var i && i + 1 < args.Length ? args[i + 1] : null;

var server = JsonNode.Parse(Value("--mcp-config")!)!["mcpServers"]!["residence"]!;
using var http = new HttpClient { Timeout = Timeout.InfiniteTimeSpan };
http.DefaultRequestHeaders.Add("Authorization", ((string)server["headers"]!["Authorization"]!).Replace("${RESIDENCE_KEY}", Environment.GetEnvironmentVariable("RESIDENCE_KEY")));
var number = 0;
async Task<JsonNode> Desk(string method, JsonObject parameters)
{
    var body = new JsonObject { ["jsonrpc"] = "2.0", ["id"] = ++number, ["method"] = method, ["params"] = parameters };
    using var answer = await http.PostAsync((string)server["url"]!, new StringContent(body.ToJsonString(), Encoding.UTF8, "application/json"));
    answer.EnsureSuccessStatusCode();
    var text = await answer.Content.ReadAsStringAsync();
    if (answer.Content.Headers.ContentType?.MediaType == "text/event-stream") text = text.Split('\n').First(l => l.StartsWith("data: "))[6..];
    return JsonNode.Parse(text)!["result"]!;
}
async Task<string> Tool(string name, JsonObject input) => (string)(await Desk("tools/call", new JsonObject { ["name"] = name, ["arguments"] = input }))["content"]![0]!["text"]!;
async Task<JsonNode> Ask(string tool, JsonObject input) => JsonNode.Parse(await Tool("ask", new JsonObject { ["tool_name"] = tool, ["input"] = input.DeepClone(), ["tool_use_id"] = "t" + number }))!;

await Desk("initialize", new JsonObject { ["protocolVersion"] = "2025-06-18" });
var cost = args.Contains("--resume") ? 0.10 : 0;
var tools = (await Desk("tools/list", []))["tools"]!.AsArray();
var session = Value("--resume") ?? Guid.NewGuid().ToString();
void Say(JsonObject line) { line["session_id"] = session; Console.WriteLine(line.ToJsonString()); Console.Out.Flush(); }
void Speak(string text) => Say(new JsonObject { ["type"] = "assistant", ["message"] = new JsonObject { ["role"] = "assistant", ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = text }) } });
void Did(string tool, JsonObject input, JsonNode result, bool error = false)
{
    var id = "use" + ++number;
    Say(new JsonObject { ["type"] = "assistant", ["message"] = new JsonObject { ["role"] = "assistant", ["content"] = new JsonArray(new JsonObject { ["type"] = "tool_use", ["id"] = id, ["name"] = tool, ["input"] = input.DeepClone() }) } });
    Say(new JsonObject { ["type"] = "user", ["message"] = new JsonObject { ["role"] = "user", ["content"] = new JsonArray(new JsonObject { ["type"] = "tool_result", ["tool_use_id"] = id, ["content"] = result, ["is_error"] = error }) } });
}

while (await Console.In.ReadLineAsync() is { } line)
{
    var text = (string)JsonNode.Parse(line)!["message"]!["content"]!;
    Say(new JsonObject { ["type"] = "system", ["subtype"] = "init", ["cwd"] = Environment.CurrentDirectory });
    Say(new JsonObject { ["type"] = "rate_limit_event", ["rate_limit_info"] = new JsonObject { ["unifiedWindows"] = new JsonObject { ["five_hour"] = new JsonObject { ["utilization"] = 0.45, ["resetsAt"] = DateTimeOffset.Now.AddHours(2).ToUnixTimeSeconds() }, ["seven_day"] = new JsonObject { ["utilization"] = 0.13, ["resetsAt"] = DateTimeOffset.Now.AddDays(4).ToUnixTimeSeconds() } } } });
    var last = $"You said: {text}";
    if (text.Contains("CRASH")) { Console.Error.WriteLine("made-up error"); return 1; }
    if (text.Contains("SLEEP")) await Task.Delay(600000);
    if (text.Contains("WHO")) last = $"resumed {args.Contains("--resume")}, mode {Value("--permission-mode")}, tools {tools.Count}, folder {Environment.CurrentDirectory}, about {Value("--append-system-prompt")}";
    if (text.Contains("SHARE") && tools.Count > 1)
    {
        var team = tools[1]!["inputSchema"]!["properties"]!["to"]!["enum"]!.AsArray().Select(n => (string)n!).ToArray();
        foreach (var (i, name) in team.Index()) Speak(await Tool("give_task", new JsonObject { ["to"] = name, ["task"] = i == 0 ? "RUN and WRITE and PICTURE" : "Read the texts" }));
        last = "I shared the work.";
    }
    if (text.Contains("RUN"))
    {
        var input = new JsonObject { ["command"] = "npm test\nnpm run build", ["description"] = "Runs the tests" };
        var answer = await Ask("Bash", input);
        var yes = (string?)answer["behavior"] == "allow";
        Did("Bash", input, yes ? "12 tests passed" : (string)answer["message"]!, !yes);
        last = yes ? "The tests passed." : $"Not allowed: {answer["message"]}";
    }
    if (text.Contains("WRITE"))
    {
        var input = new JsonObject { ["file_path"] = Path.Combine(Environment.CurrentDirectory, "src", "page.js"), ["old_string"] = "const a = 1;\nconst b = 2;\nshow(a);", ["new_string"] = "const a = 1;\nconst b = 3;\nconst c = 4;\nshow(a);" };
        if ((string?)(await Ask("Edit", input))["behavior"] == "allow") Did("Edit", input, "ok");
    }
    if (text.Contains("PICTURE"))
        Did("Read", new JsonObject { ["file_path"] = "shot.png" }, new JsonArray(new JsonObject { ["type"] = "image", ["source"] = new JsonObject { ["type"] = "base64", ["media_type"] = "image/png", ["data"] = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" } }));
    if (text.Contains("QUESTION"))
    {
        var answer = await Ask("AskUserQuestion", new JsonObject { ["questions"] = new JsonArray(
            new JsonObject { ["question"] = "Which color?", ["header"] = "Color", ["multiSelect"] = false, ["options"] = new JsonArray(new JsonObject { ["label"] = "Red", ["description"] = "Warm" }, new JsonObject { ["label"] = "Blue", ["description"] = "Calm" }) },
            new JsonObject { ["question"] = "Which pages?", ["header"] = "Pages", ["multiSelect"] = true, ["options"] = new JsonArray(new JsonObject { ["label"] = "Home" }, new JsonObject { ["label"] = "Map" }) }) });
        last = $"Answers: {answer["updatedInput"]?["answers"]?.ToJsonString() ?? (string?)answer["message"]}";
    }
    Speak(last);
    Say(new JsonObject { ["type"] = "result", ["subtype"] = "success", ["is_error"] = false, ["result"] = last, ["total_cost_usd"] = cost += 0.02 });
}
return 0;
