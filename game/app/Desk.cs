using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace AgentResidence;

/// <summary>
/// The desk where the agents ask. It is a tiny MCP server that only this computer can reach: 127.0.0.1, a random port,
/// and a different random key for every agent. A request waits here until the person answers in the game.
/// </summary>
sealed class Desk : IDisposable
{
    record Agent(string Id, string[] Team, string[] Boards);
    record Request(string AgentId, JsonObject Input, TaskCompletionSource<JsonObject> Answer);

    readonly HttpListener http = new();
    readonly ConcurrentDictionary<string, Agent> keys = [];
    readonly ConcurrentDictionary<string, Request> open = [];
    readonly Action<string, object> ask;
    readonly Action<string, string> gone;
    readonly Action<string, object> task, rules;
    readonly int port;

    public Desk(Action<string, object> ask, Action<string, string> gone, Action<string, object> task, Action<string, object> rules)
    {
        (this.ask, this.gone, this.task, this.rules) = (ask, gone, task, rules);
        using (var free = new TcpListener(IPAddress.Loopback, 0)) { free.Start(); port = ((IPEndPoint)free.LocalEndpoint).Port; }
        http.Prefixes.Add($"http://127.0.0.1:{port}/");
        http.Start();
        _ = Task.Run(ListenAsync);
    }

    /// <summary>For `claude`. The key itself is not here: it goes through the environment of that one process.</summary>
    public string Config => new JsonObject
    {
        ["mcpServers"] = new JsonObject
        {
            ["residence"] = new JsonObject
            {
                ["type"] = "http", ["url"] = $"http://127.0.0.1:{port}/mcp",
                ["headers"] = new JsonObject { ["Authorization"] = "Bearer ${RESIDENCE_KEY}" },
            },
        },
    }.ToJsonString();

    public string Open(string id, string[] team, string[] boards)
    {
        var key = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        keys[key] = new(id, team, boards);
        return key;
    }

    /// <summary>The agent is gone, so nobody waits for the answers any more.</summary>
    public void Close(string key)
    {
        if (!keys.TryRemove(key, out var agent) || keys.Values.Any(a => a.Id == agent.Id)) return;
        foreach (var (id, r) in open) if (r.AgentId == agent.Id) r.Answer.TrySetResult(No("The app was closed."));
    }

    /// <summary>The answer of the person. A "yes" is only for what the agent asked: the page cannot change the input.</summary>
    public void Answer(string agent, JsonElement m)
    {
        if (!open.TryGetValue(m.GetProperty("request").GetString()!, out var r) || r.AgentId != agent) return;
        if (!m.GetProperty("yes").GetBoolean())
        {
            var note = m.TryGetProperty("note", out var n) ? n.GetString() : null;
            r.Answer.TrySetResult(No(string.IsNullOrWhiteSpace(note) ? "The person said no. Do not try this again in another way. If you cannot go on without it, stop and say so." : $"The person said no: {note}"));
            return;
        }
        var yes = new JsonObject { ["behavior"] = "allow" };
        if ((string?)r.Input["tool_name"] == Rules && r.Input["input"] is JsonObject change) agreed[agent + Same(change)] = true;
        if ((string?)r.Input["tool_name"] == "AskUserQuestion" && m.TryGetProperty("answers", out var answers) && r.Input["input"] is JsonObject asked)
        {
            var input = asked.DeepClone().AsObject();
            input["answers"] = JsonNode.Parse(answers.GetRawText());
            yes["updatedInput"] = input;
        }
        r.Answer.TrySetResult(yes);
    }

    // In automatic mode Claude Code may start this tool without a question. The board changes only after your yes, so then we ask here.
    const string Rules = "mcp__residence__change_rules";
    readonly ConcurrentDictionary<string, bool> agreed = [];
    static string Same(JsonObject change) => string.Join('\n', change["board"]?.ToJsonString(), change["add"]?.ToJsonString(), change["remove"]?.ToJsonString());

    static JsonObject No(string text) => new() { ["behavior"] = "deny", ["message"] = text };

    async Task ListenAsync()
    {
        while (http.IsListening)
        {
            HttpListenerContext call;
            try { call = await http.GetContextAsync(); } catch (Exception e) when (e is HttpListenerException or ObjectDisposedException or InvalidOperationException) { return; }
            _ = Task.Run(async () => { try { await ServeAsync(call); } catch (Exception e) when (e is HttpListenerException or IOException or JsonException or ObjectDisposedException or InvalidOperationException) { try { call.Response.Abort(); } catch (ObjectDisposedException) { } } });
        }
    }

    async Task ServeAsync(HttpListenerContext call)
    {
        var (request, response) = (call.Request, call.Response);
        // A web page must never reach this, even with a trick: pages send an Origin, and nobody else knows the key.
        var key = request.Headers["Authorization"] is { } h && h.StartsWith("Bearer ") ? h[7..] : "";
        if (request.Headers["Origin"] is not null || !keys.TryGetValue(key, out var agent)) { response.StatusCode = 401; response.Close(); return; }
        if (request.HttpMethod != "POST" || request.Url!.AbsolutePath != "/mcp") { response.StatusCode = 405; response.Close(); return; }
        using var reader = new StreamReader(request.InputStream, Encoding.UTF8);
        if (JsonNode.Parse(await reader.ReadToEndAsync()) is not JsonObject message || message["id"] is not { } id) { response.StatusCode = 202; response.Close(); return; }

        var parameters = message["params"] as JsonObject;
        if ((string?)message["method"] == "tools/call") { await CallAsync(agent, id, parameters, response); return; }
        JsonNode? result = (string?)message["method"] switch
        {
            "initialize" => new JsonObject
            {
                ["protocolVersion"] = parameters?["protocolVersion"]?.DeepClone() ?? "2025-06-18",
                ["capabilities"] = new JsonObject { ["tools"] = new JsonObject() },
                ["serverInfo"] = new JsonObject { ["name"] = "residence", ["version"] = "1.0.0" },
            },
            "tools/list" => new JsonObject { ["tools"] = Tools(agent) },
            _ => new JsonObject(),
        };
        var body = Encoding.UTF8.GetBytes(Reply(id, result));
        response.ContentType = "application/json";
        await response.OutputStream.WriteAsync(body);
        response.Close();
    }

    static string Reply(JsonNode id, JsonNode? result) => new JsonObject { ["jsonrpc"] = "2.0", ["id"] = id.DeepClone(), ["result"] = result }.ToJsonString();

    static JsonArray Tools(Agent agent)
    {
        var tools = new JsonArray(new JsonObject
        {
            ["name"] = "ask", ["description"] = "Used by Claude Code itself to ask the person for permission. Do not call it.",
            ["inputSchema"] = new JsonObject { ["type"] = "object", ["additionalProperties"] = true },
        });
        if (agent.Team.Length > 0) tools.Add((JsonNode)new JsonObject
        {
            ["name"] = "give_task", ["description"] = "Give one task to one worker of your team. The worker starts at once and you get the results in a later message.",
            ["inputSchema"] = new JsonObject
            {
                ["type"] = "object", ["required"] = new JsonArray("to", "task"),
                ["properties"] = new JsonObject
                {
                    ["to"] = new JsonObject { ["type"] = "string", ["enum"] = new JsonArray([.. agent.Team.Select(t => (JsonNode)t)]) },
                    ["task"] = new JsonObject { ["type"] = "string", ["description"] = "Everything the worker needs to know. The worker did not hear the order." },
                },
            },
        });
        // It is not on the list of allowed tools, so Claude Code asks the person before every change.
        if (agent.Boards.Length > 0) tools.Add((JsonNode)new JsonObject
        {
            ["name"] = "change_rules", ["description"] = "Change the rules on a board in the office. Only when the Boss tells you to add or remove a rule. The Boss sees the change and says yes or no.",
            ["inputSchema"] = new JsonObject
            {
                ["type"] = "object", ["required"] = new JsonArray("board"),
                ["properties"] = new JsonObject
                {
                    ["board"] = new JsonObject { ["type"] = "string", ["enum"] = new JsonArray([.. agent.Boards.Select(t => (JsonNode)t)]) },
                    ["add"] = new JsonObject { ["type"] = "array", ["items"] = new JsonObject { ["type"] = "string" }, ["description"] = "New rules, each one short sentence." },
                    ["remove"] = new JsonObject { ["type"] = "array", ["items"] = new JsonObject { ["type"] = "string" }, ["description"] = "Rules to take away, with exactly the same words as on the board." },
                },
            },
        });
        return tools;
    }

    /// <summary>The answer can take hours. Small signs of life keep the line open.</summary>
    async Task CallAsync(Agent agent, JsonNode id, JsonObject? parameters, HttpListenerResponse response)
    {
        var name = (string?)parameters?["name"];
        var input = parameters?["arguments"] as JsonObject ?? [];
        response.ContentType = "text/event-stream";
        response.SendChunked = true;
        async Task Send(string text) { await response.OutputStream.WriteAsync(Encoding.UTF8.GetBytes(text)); await response.OutputStream.FlushAsync(); }

        string answer;
        async Task<JsonObject> Ask(JsonObject what)
        {
            var number = Guid.NewGuid().ToString("N");
            var r = open[number] = new(agent.Id, what, new(TaskCreationOptions.RunContinuationsAsynchronously));
            try
            {
                ask(agent.Id, new { request = number, tool = (string?)what["tool_name"], input = what["input"], use = (string?)what["tool_use_id"] });
                await Send(": asked\n\n");
                while (await Task.WhenAny(r.Answer.Task, Task.Delay(15000)) != r.Answer.Task) await Send(": waiting\n\n");
                return await r.Answer.Task;
            }
            finally { open.TryRemove(number, out _); if (!r.Answer.Task.IsCompleted) gone(agent.Id, number); }
        }
        if (name == "ask") answer = (await Ask(input)).ToJsonString();
        else if (name == "give_task" && agent.Team.Contains((string?)input["to"]) && input["task"]?.GetValueKind() == JsonValueKind.String)
        {
            task(agent.Id, new { to = (string?)input["to"], text = (string?)input["task"] });
            answer = $"{input["to"]} has the task. Give the other tasks now, then end your turn. The results come to you in a new message.";
        }
        else if (name == "change_rules" && agent.Boards.Contains((string?)input["board"]))
        {
            var no = agreed.TryRemove(agent.Id + Same(input), out _) ? null : await Ask(new JsonObject { ["tool_name"] = Rules, ["input"] = input.DeepClone() });
            agreed.TryRemove(agent.Id + Same(input), out _);
            if (no is null || (string?)no["behavior"] == "allow") { rules(agent.Id, input); answer = "The board is changed."; }
            else answer = (string?)no["message"] ?? "The person said no.";
        }
        else answer = "This does not exist.";
        var result = new JsonObject { ["content"] = new JsonArray(new JsonObject { ["type"] = "text", ["text"] = answer }) };
        await Send($"event: message\ndata: {Reply(id, result)}\n\n");
        response.Close();
    }

    public void Dispose()
    {
        foreach (var r in open.Values) r.Answer.TrySetResult(No("The app was closed."));
        http.Close();
    }
}
