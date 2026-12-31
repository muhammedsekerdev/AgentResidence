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
// Like the real one, it has a list of all sessions with a running process. "hold <session>" is a quiet window somewhere else.
var book = Path.Combine(AppContext.BaseDirectory, "open"); Directory.CreateDirectory(book);
var page = Path.Combine(book, Environment.ProcessId + ".json");
void Register(string id) => File.WriteAllText(page, new JsonObject { ["pid"] = Environment.ProcessId, ["cwd"] = Environment.CurrentDirectory, ["kind"] = "interactive", ["startedAt"] = DateTimeOffset.Now.ToUnixTimeMilliseconds(), ["sessionId"] = id, ["name"] = "made up", ["status"] = "idle" }.ToJsonString());
bool Runs(string file) { try { using var p = System.Diagnostics.Process.GetProcessById(int.Parse(Path.GetFileNameWithoutExtension(file))); return !p.HasExited; } catch (ArgumentException) { File.Delete(file); return false; } }
JsonNode? Read(string file) { try { return JsonNode.Parse(File.ReadAllText(file)); } catch (Exception e) when (e is IOException or JsonException) { return null; } }
if (args is ["agents", ..]) { if (File.Exists(Path.Combine(book, "BROKEN"))) { Console.Error.WriteLine("error: unknown option '--json'"); return 1; } Console.WriteLine(new JsonArray([.. Directory.GetFiles(book, "*.json").Where(Runs).Select(Read).OfType<JsonNode>()]).ToJsonString()); return 0; }
if (args is ["hold", var kept]) { Register(kept); while (File.Exists(page)) await Task.Delay(200); return 0; }
string? Value(string name) => Array.IndexOf(args, name) is >= 0 and var i && i + 1 < args.Length ? args[i + 1] : null;

if (Value("--output-format") == "json") // the drawing of an office
{
    var words = await Console.In.ReadToEndAsync();
    JsonObject Part(string s, double x, double y, double z, double w, double h, double d, string c) => new() { ["s"] = s, ["at"] = new JsonArray(x, y, z), ["size"] = new JsonArray(w, h, d), ["c"] = c, ["m"] = "paint" };
    JsonObject Thing(string name) => new() { ["name"] = name, ["parts"] = new JsonArray(Part("box", 0, .5, 0, 1.2, 1, .8, "#c96f4a"), Part("ball", 0, 1.3, 0, .6, .6, .6, "#f1d9a8"), Part("cone", .4, 1.2, 0, .3, .5, .3, "#5d7a5a")) };
    var plan = new JsonObject { ["idea"] = "Uydurma tasarım", ["accent"] = "#a8553f", ["wall"] = "#f3e2d0", ["rug"] = "#c96f4a", ["floor"] = "oak", ["desks"] = "flank", ["roof"] = "discs", ["pictures"] = new JsonArray("<svg viewBox='0 0 500 700'><rect width='500' height='700' fill='#f3c98b'/><circle cx='250' cy='300' r='140' fill='#a8553f'/></svg>", "<svg onload='alert(1)'></svg>"), ["big"] = new JsonArray(Thing("one"), Thing("two"), Thing("three")), ["small"] = new JsonArray(Thing("four"), Thing("five")) };
    Console.WriteLine(new JsonObject { ["type"] = "result", ["result"] = words.Contains("BROKEN") ? "Sorry, no plan." : "```json\n" + plan.ToJsonString() + "\n```", ["total_cost_usd"] = 0.03 }.ToJsonString());
    return 0;
}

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
var asked = 0;
async Task<JsonNode> Ask(string tool, JsonObject input) => JsonNode.Parse(await Tool("ask", new JsonObject { ["tool_name"] = tool, ["input"] = input.DeepClone(), ["tool_use_id"] = "t" + ++asked }))!;

await Desk("initialize", new JsonObject { ["protocolVersion"] = "2025-06-18" });
var cost = args.Contains("--resume") ? 0.10 : 0;
var tools = (await Desk("tools/list", []))["tools"]!.AsArray();
var session = (args.Contains("--fork-session") ? null : Value("--resume")) ?? Guid.NewGuid().ToString();
Register(session); AppDomain.CurrentDomain.ProcessExit += (_, _) => File.Delete(page);
void Say(JsonObject line) { line["session_id"] = session; Console.WriteLine(line.ToJsonString()); Console.Out.Flush(); }
void Speak(string text) => Say(new JsonObject { ["type"] = "assistant", ["message"] = new JsonObject { ["role"] = "assistant", ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = text }) } });
void Did(string tool, JsonObject input, JsonNode result, bool error = false)
{
    var id = "use" + ++number;
    Say(new JsonObject { ["type"] = "assistant", ["message"] = new JsonObject { ["role"] = "assistant", ["content"] = new JsonArray(new JsonObject { ["type"] = "tool_use", ["id"] = id, ["name"] = tool, ["input"] = input.DeepClone() }) } });
    Say(new JsonObject { ["type"] = "user", ["message"] = new JsonObject { ["role"] = "user", ["content"] = new JsonArray(new JsonObject { ["type"] = "tool_result", ["tool_use_id"] = id, ["content"] = result, ["is_error"] = error }) } });
}

// The mode: a file NOAUTO makes automatic impossible, DEAF makes this program ignore a change, OLD is a version without the mode.
bool Flag(string name) => File.Exists(Path.Combine(book, name));
if (Value("--permission-mode") == "auto" && Flag("OLD")) { Console.Error.WriteLine("error: option '--permission-mode <mode>' argument 'auto' is invalid."); return 1; }
var mode = Value("--permission-mode") == "auto" && !Flag("NOAUTO") ? "auto" : "default";
var denied = new JsonArray();
var orders = System.Threading.Channels.Channel.CreateUnbounded<string>();
_ = Task.Run(async () =>
{
    while (await Console.In.ReadLineAsync() is { } line)
    {
        var m = JsonNode.Parse(line)!;
        if ((string?)m["type"] != "control_request") { orders.Writer.TryWrite((string)m["message"]!["content"]!); continue; }
        if (Flag("DEAF")) continue;
        mode = (string)m["request"]!["mode"]!;
        Say(new JsonObject { ["type"] = "control_response", ["response"] = new JsonObject { ["subtype"] = "success", ["request_id"] = (string)m["request_id"]!, ["response"] = new JsonObject { ["mode"] = mode } } });
        Say(new JsonObject { ["type"] = "system", ["subtype"] = "status", ["permissionMode"] = mode });
    }
    orders.Writer.Complete();
});

await foreach (var order in orders.Reader.ReadAllAsync())
{
    var text = order;
    denied = [];
    Say(new JsonObject { ["type"] = "system", ["subtype"] = "init", ["cwd"] = Environment.CurrentDirectory, ["permissionMode"] = mode });
    Say(new JsonObject { ["type"] = "rate_limit_event", ["rate_limit_info"] = new JsonObject { ["unifiedWindows"] = new JsonObject { ["five_hour"] = new JsonObject { ["utilization"] = 0.45, ["resetsAt"] = DateTimeOffset.Now.AddHours(2).ToUnixTimeSeconds() }, ["seven_day"] = new JsonObject { ["utilization"] = 0.13, ["resetsAt"] = DateTimeOffset.Now.AddDays(4).ToUnixTimeSeconds() } } } });
    var last = $"You said: {text}";
    text = text.Split("\n\nReports of the projects")[0]; // a report can have the same words, but it is not an order
    if (text.Contains("BLIND")) File.WriteAllText(Path.Combine(book, "BROKEN"), "");
    if (text.Contains("SHUT ")) foreach (var f in Directory.GetFiles(book, "*.json").Where(f => (string?)Read(f)?["sessionId"] == text.Split("SHUT ")[1][..36])) File.Delete(f); // the other window closes
    foreach (var flag in new[] { "NOAUTO", "DEAF", "OLD" }) { if (text.Contains("SET " + flag)) File.WriteAllText(Path.Combine(book, flag), ""); if (text.Contains("UNSET " + flag)) File.Delete(Path.Combine(book, flag)); }
    if (text.Contains("SLOWLY")) for (var i = 0; i < 100 && !(mode == "default" && i > 5); i++) await Task.Delay(100); // time to change the mode
    if (text.Contains("PUSH") || text.StartsWith("Automatic mode blocked") && text.Contains("git push"))
    {
        // The real one does not ask when automatic mode blocks something: the agent hears no, and the result lists it.
        var input = new JsonObject { ["command"] = "git push --force origin main", ["description"] = "Force push" };
        if (mode == "auto")
        {
            Did("Bash", input, "Permission for this action was denied by the Claude Code auto mode classifier. Reason: [Destructive or Unwanted Actions]. If you have other tasks that don't depend on this action, continue working on those.", true);
            denied.Add((JsonNode)new JsonObject { ["tool_name"] = "Bash", ["tool_use_id"] = "use" + number, ["tool_input"] = input.DeepClone() });
            last = "Auto mode blocked the push.";
        }
        else last = (string?)(await Ask("Bash", input))["behavior"] == "allow" ? "I pushed." : "You said no to the push.";
    }
    if (text.Contains("IMPORTANT")) last = (string?)(await Ask("Bash", new JsonObject { ["command"] = "made-up important command" }))["behavior"] == "allow" ? "Important work is done." : "Important work is not done.";
    if (text.Contains("CRASH")) { Console.Error.WriteLine("made-up error"); return 1; }
    if (text.Contains("SLEEP")) await Task.Delay(600000);
    if (text.Contains("WHO")) last = $"resumed {args.Contains("--resume")}, mode {(mode == "auto" ? "auto" : "manual")}, tools {tools.Count}, folder {Environment.CurrentDirectory}, name {Value("--name")}, forked {args.Contains("--fork-session")}, about {Value("--append-system-prompt")}";
    if (text.Contains("RULE") && mode == "auto") last = await Tool("change_rules", new JsonObject { ["board"] = (string)tools[^1]!["inputSchema"]!["properties"]!["board"]!["enum"]![0]!, ["add"] = new JsonArray("A rule from automatic mode.") });
    else if (text.Contains("RULE"))
    {
        var input = new JsonObject { ["board"] = (string)tools[^1]!["inputSchema"]!["properties"]!["board"]!["enum"]![0]!, ["add"] = new JsonArray("A new rule from the agent."), ["remove"] = new JsonArray("Told by order") };
        var answer = await Ask("mcp__residence__change_rules", input);
        last = (string?)answer["behavior"] == "allow" ? await Tool("change_rules", input) : $"Not allowed: {answer["message"]}";
    }
    if (text.StartsWith("TELL ") && tools.Count > 1) last = await Tool("give_task", new JsonObject { ["to"] = text[5..].Split('\n')[0], ["task"] = "made-up task" });
    if (text.Contains("SHARE") && tools.Count > 1)
    {
        var team = tools[1]!["inputSchema"]!["properties"]!["to"]!["enum"]!.AsArray().Select(n => (string)n!).ToArray();
        foreach (var (i, name) in team.Index()) Speak(await Tool("give_task", new JsonObject { ["to"] = name, ["task"] = i == 0 ? "RUN and WRITE and PICTURE" : "Read the texts" }));
        last = "I shared the work.";
    }
    if (text.Contains("RUN"))
    {
        var input = new JsonObject { ["command"] = "npm test\nnpm run build", ["description"] = "Runs the tests" };
        var answer = mode == "auto" ? new JsonObject { ["behavior"] = "allow" } : await Ask("Bash", input);
        var yes = (string?)answer["behavior"] == "allow";
        Did("Bash", input, yes ? "12 tests passed" : (string)answer["message"]!, !yes);
        if (!yes) denied.Add((JsonNode)new JsonObject { ["tool_name"] = "Bash", ["tool_use_id"] = "t" + asked, ["tool_input"] = input.DeepClone() });
        last = yes ? "The tests passed." : $"Not allowed: {answer["message"]}";
    }
    if (text.Contains("WRITE"))
    {
        var input = new JsonObject { ["file_path"] = Path.Combine(Environment.CurrentDirectory, "src", "page.js"), ["old_string"] = "const a = 1;\nconst b = 2;\nshow(a);", ["new_string"] = "const a = 1;\nconst b = 3;\nconst c = 4;\nshow(a);" };
        if (mode == "auto" || (string?)(await Ask("Edit", input))["behavior"] == "allow") Did("Edit", input, "ok");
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
    Say(new JsonObject { ["type"] = "result", ["subtype"] = "success", ["is_error"] = false, ["result"] = last, ["permission_denials"] = denied, ["total_cost_usd"] = cost += 0.02 });
}
return 0;
