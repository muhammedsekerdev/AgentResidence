using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace AgentResidence;

/// <summary>
/// Every person in the game is one Claude Code session. This class starts the `claude` program that is already on
/// this computer, one process for each person who works, and passes messages between that program and the game.
/// It never answers a permission request by itself, and it never uses an option that turns the checks off.
/// </summary>
sealed class Agents : IDisposable
{
    const int AtTheSameTime = 5;                        // more people wait for a free place, to save memory
    static readonly TimeSpan Rest = TimeSpan.FromMinutes(5); // a process without work is closed, the session stays

    readonly string? program;
    readonly string home;
    readonly Action<object> tell;
    readonly Desk desk;
    readonly ProcessGroup group = new();
    readonly Dictionary<string, Worker> workers = [];
    readonly List<(string Id, JsonElement Order)> waiting = [];
    readonly System.Windows.Forms.Timer clock = new() { Interval = 15000 };

    public Agents(string home, string? program, Action<object> tell)
    {
        this.home = home;
        this.tell = tell;
        this.program = program ?? Find();
        desk = new Desk((id, ask) => Post(id, new { ask }), (id, gone) => Post(id, new { gone }), (id, task) => Post(id, new { task }));
        clock.Tick += (_, _) => { foreach (var w in workers.Values.Where(w => !w.Busy && DateTime.UtcNow - w.Last > Rest).ToArray()) Close(w); };
        clock.Start();
    }

    public int Working => workers.Values.Count(w => w.Busy);

    void Post(string id, object more) => tell(new { agent = id, @event = more });

    static string? Find()
    {
        var own = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".local", "bin", "claude.exe");
        var places = (Environment.GetEnvironmentVariable("PATH") ?? "").Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries).Select(p => Path.Combine(p.Trim('"'), "claude.exe"));
        // An installation with npm puts a script on the PATH, and the program near it.
        var npm = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
        return places.Prepend(own).Append(npm).FirstOrDefault(File.Exists);
    }

    /// <summary>Is Claude Code here, and are you signed in? We ask the program itself, and keep only yes or no.</summary>
    public async Task<object> CheckAsync()
    {
        if (program is null) return new { found = false, signedIn = false };
        var signedIn = false;
        try
        {
            using var process = Process.Start(Info(home, ["auth", "status", "--json"]))!;
            process.StandardInput.Close();
            var text = await process.StandardOutput.ReadToEndAsync().WaitAsync(TimeSpan.FromSeconds(20));
            signedIn = JsonNode.Parse(text)?["loggedIn"]?.GetValue<bool>() ?? false;
        }
        catch (Exception e) when (e is TimeoutException or JsonException or InvalidOperationException or FormatException) { }
        return new { found = true, signedIn };
    }

    /// <summary>What Claude Code would load from a project folder without a question. The person sees this list before the first start.</summary>
    public static string[] Loads(string folder) =>
        [.. new[] { "CLAUDE.md", @".claude\settings.json", @".claude\settings.local.json", ".mcp.json" }.Where(f => File.Exists(Path.Combine(folder, f)))];

    ProcessStartInfo Info(string folder, IEnumerable<string> arguments)
    {
        var info = new ProcessStartInfo(program!, arguments)
        {
            WorkingDirectory = folder, UseShellExecute = false, CreateNoWindow = true,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        // Started from inside another agent (only while we develop): do not take over the settings of that agent.
        if (info.Environment.ContainsKey("CLAUDECODE"))
            foreach (var name in info.Environment.Keys.Where(k => k.StartsWith("CLAUDE") || k.StartsWith("MCP_") || k == "ANTHROPIC_BASE_URL").ToArray()) info.Environment.Remove(name);
        return info;
    }

    /// <summary>A message from the game.</summary>
    public void Hear(JsonElement m)
    {
        var id = m.GetProperty("id").GetString()!;
        switch (m.GetProperty("act").GetString())
        {
            case "say": Say(id, m); break;
            case "answer": desk.Answer(id, m); break;
            case "stop": Stop(id); break;
        }
    }

    void Say(string id, JsonElement m)
    {
        if (program is null) { Post(id, new { failed = "missing" }); return; }
        if (!workers.TryGetValue(id, out var w))
        {
            if (workers.Count >= AtTheSameTime && workers.Values.Where(w => !w.Busy).MinBy(w => w.Last) is { } free) Close(free);
            if (workers.Count >= AtTheSameTime) { waiting.Add((id, m.Clone())); Post(id, new { queued = true }); return; }
            var folder = Text(m, "folder") is { Length: > 0 } own ? own : home;
            if (!Directory.Exists(folder)) { Post(id, new { failed = "folder" }); return; }
            try { w = Open(id, folder, m); }
            catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException) { Post(id, new { failed = e.Message }); return; }
        }
        w.Turns++;
        w.Last = DateTime.UtcNow;
        var line = new JsonObject { ["type"] = "user", ["message"] = new JsonObject { ["role"] = "user", ["content"] = Text(m, "text") } }.ToJsonString();
        _ = w.WriteAsync(line);
    }

    static string Text(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

    Worker Open(string id, string folder, JsonElement m)
    {
        var key = desk.Open(id, m.TryGetProperty("team", out var team) && team.ValueKind == JsonValueKind.Array ? [.. team.EnumerateArray().Select(t => t.GetString()!)] : []);
        List<string> arguments = [
            "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
            "--permission-mode", "manual", "--permission-prompt-tool", "mcp__residence__ask",
            "--mcp-config", desk.Config, "--append-system-prompt", Text(m, "about"),
        ];
        if (Text(m, "name") is { Length: > 0 } name) arguments.AddRange(["--name", name]);
        if (Text(m, "model") is { Length: > 0 } model) arguments.AddRange(["--model", model]);
        // Giving a task to a colleague is a message inside the game, so it needs no question.
        if (team.ValueKind == JsonValueKind.Array) arguments.AddRange(["--allowedTools", "mcp__residence__give_task"]);
        if (Text(m, "session") is { Length: > 0 } session) arguments.AddRange(["--resume", session]);
        var info = Info(folder, arguments);
        info.Environment["RESIDENCE_KEY"] = key;
        // You may take hours to answer: no limit for a silent line, and the question never goes to the background.
        info.Environment["MCP_TOOL_TIMEOUT"] = "86400000";
        info.Environment["CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT"] = "0";
        info.Environment["CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS"] = "0";
        var w = workers[id] = new Worker(id, key, Process.Start(info)!);
        group.Add(w.Process);
        _ = ListenAsync(w);
        return w;
    }

    async Task ListenAsync(Worker w)
    {
        var errors = ReadEndAsync(w.Process.StandardError);
        try
        {
            while (await w.Process.StandardOutput.ReadLineAsync() is { } line)
            {
                JsonNode? message;
                try { message = JsonNode.Parse(line); } catch (JsonException) { continue; }
                if (message is not JsonObject || w.Closing) continue; // a stopped agent has nothing to say any more
                w.Last = DateTime.UtcNow;
                var kind = (string?)message["type"];
                if (kind == "result") w.Turns = Math.Max(0, w.Turns - 1);
                if (kind is "system" or "assistant" or "user" or "result" or "rate_limit_event") Post(w.Id, new { line = message });
                if (!w.Busy && waiting.Count > 0) Close(w); // somebody waits for this place
            }
        }
        catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException) { }
        var text = await errors;
        if (workers.GetValueOrDefault(w.Id) == w) workers.Remove(w.Id);
        desk.Close(w.Key);
        if (w.Turns > 0 && !w.Closing) Post(w.Id, new { failed = text.Length > 0 ? text : "stopped" });
        w.Process.Dispose();
        if (waiting.Count > 0 && (workers.Count < AtTheSameTime || workers.Values.Any(o => !o.Busy))) { var next = waiting[0]; waiting.RemoveAt(0); Say(next.Id, next.Order); }
    }

    static async Task<string> ReadEndAsync(StreamReader reader)
    {
        var last = "";
        try { while (await reader.ReadLineAsync() is { } line) if (line.Trim().Length > 0) last = line.Trim(); } catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException) { }
        return last.Length > 400 ? last[..400] : last;
    }

    /// <summary>The Patron stops the work. The session stays, so the person can go on later.</summary>
    void Stop(string id)
    {
        waiting.RemoveAll(w => w.Id == id);
        if (workers.TryGetValue(id, out var w)) { w.Closing = true; workers.Remove(id); desk.Close(w.Key); w.Kill(); }
        Post(id, new { stopped = true });
    }

    void Close(Worker w)
    {
        w.Closing = true;
        workers.Remove(w.Id);
        desk.Close(w.Key);
        w.Leave();
    }

    public void Dispose()
    {
        clock.Dispose();
        foreach (var w in workers.Values.ToArray()) { w.Closing = true; w.Leave(); }
        group.Dispose(); // Windows closes everything that is still open
        desk.Dispose();
    }

    sealed class Worker(string id, string key, Process process)
    {
        readonly SemaphoreSlim line = new(1);
        public string Id => id;
        public string Key => key;
        public Process Process => process;
        public int Turns;
        public bool Closing;
        public DateTime Last = DateTime.UtcNow;
        public bool Busy => Turns > 0;

        public async Task WriteAsync(string text)
        {
            await line.WaitAsync();
            try { await process.StandardInput.WriteLineAsync(text); await process.StandardInput.FlushAsync(); }
            catch (Exception e) when (e is IOException or ObjectDisposedException or InvalidOperationException) { }
            finally { line.Release(); }
        }

        /// <summary>The end of the input is the polite way to close the program.</summary>
        public void Leave()
        {
            try { process.StandardInput.Close(); } catch (Exception e) when (e is IOException or InvalidOperationException) { }
            _ = Task.Run(async () => { await Task.Delay(8000); Kill(); });
        }

        public void Kill() { try { if (!process.HasExited) process.Kill(entireProcessTree: true); } catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { } }
    }
}
