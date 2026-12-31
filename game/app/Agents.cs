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
    readonly Dictionary<string, Shared> shared = [];     // talks that Claude itself may use at the same time
    readonly System.Windows.Forms.Timer look = new() { Interval = 3000 };
    readonly System.Windows.Forms.Timer clock = new() { Interval = 15000 };

    public Agents(string home, string? program, Action<object> tell)
    {
        this.home = home;
        this.tell = tell;
        this.program = program ?? Find();
        desk = new Desk((id, ask) => Post(id, new { ask }), (id, gone) => Post(id, new { gone }), (id, task) => Post(id, new { task }), (id, rules) => Post(id, new { rules }));
        clock.Tick += (_, _) => { foreach (var w in workers.Values.Where(w => !w.Busy && DateTime.UtcNow - w.Last > Rest).ToArray()) Close(w); };
        clock.Start();
        look.Tick += (_, _) => LookAsync();
        look.Start();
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

    /// <summary>One question without tools, for the drawing of an office. It starts outside every project and leaves no talk behind.</summary>
    public async Task<string?> OnceAsync(string system, string text)
    {
        if (program is null) return null;
        try
        {
            using var process = Process.Start(Info(home, ["-p", "--output-format", "json", "--model", "sonnet", "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence", "--system-prompt", system]))!;
            group.Add(process);
            var errors = ReadEndAsync(process.StandardError);
            await process.StandardInput.WriteAsync(text);
            process.StandardInput.Close();
            try { return await process.StandardOutput.ReadToEndAsync().WaitAsync(TimeSpan.FromMinutes(6)); }
            catch (TimeoutException) { process.Kill(entireProcessTree: true); return null; }
        }
        catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException or InvalidOperationException) { return null; }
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
            case "say": modes[id] = Mode(m); Say(id, m); break;
            case "mode": Change(id, Mode(m)); break;
            case "watch": Watch(m); break;
            case "answer": desk.Answer(id, m); break;
            case "stop": Stop(id); break;
        }
    }

    // ---------- who decides about permissions ----------
    // "manual": Claude Code asks before it changes something. "auto": its own classifier decides which steps are ordinary,
    // and blocks the others. These two are the only modes that this program ever asks for.

    readonly Dictionary<string, string> modes = []; // what you want now, also for messages that still wait
    static string Mode(JsonElement m) => Text(m, "mode") == "auto" ? "auto" : "manual";

    void Change(string id, string mode)
    {
        modes[id] = mode;
        if (!workers.TryGetValue(id, out var w) || w.Mode == mode) return;
        if (w.Busy) SwitchAsync(w, mode); else Close(w); // the next message starts it again in the right mode
    }

    /// <summary>Changes a program in the middle of its work. If it does not say that automatic is off, we stop it.</summary>
    async void SwitchAsync(Worker w, string mode)
    {
        w.Mode = mode;
        var id = Guid.NewGuid().ToString("N");
        var done = w.Switches[id] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        _ = w.WriteAsync(new JsonObject { ["type"] = "control_request", ["request_id"] = id, ["request"] = new JsonObject { ["subtype"] = "set_permission_mode", ["mode"] = mode == "auto" ? "auto" : "default" } }.ToJsonString());
        var ok = await Task.WhenAny(done.Task, Task.Delay(5000)) == done.Task && done.Task.Result;
        w.Switches.Remove(id);
        if (ok || w.Closing || workers.GetValueOrDefault(w.Id) != w) return;
        if (mode == "auto") { if (w.Mode == "auto") w.Mode = "manual"; return; }
        Stop(w.Id);
        Post(w.Id, new { failed = "mode" });
    }

    /// <summary>Claude says in which mode it is. Your own settings must not make it freer than what you chose here.</summary>
    void Check(Worker w, JsonNode message)
    {
        if ((string?)message["permissionMode"] is not { } mode || mode is "default" or "manual" or "plan" || mode == w.Mode) return;
        if (w.Switches.Count == 0) SwitchAsync(w, w.Mode);
    }

    // ---------- one talk, two places: this game and Claude ----------

    /// <summary>The game says which talks its people have. We look at their files, so both sides know the same.</summary>
    void Watch(JsonElement m)
    {
        var now = m.GetProperty("talks").EnumerateArray().ToDictionary(t => t.GetProperty("id").GetString()!, t => t.GetProperty("session").GetString()!);
        foreach (var id in shared.Keys.Where(id => now.GetValueOrDefault(id) != shared[id].Session).ToArray()) shared.Remove(id);
        foreach (var (id, session) in now) if (!shared.ContainsKey(id)) shared[id] = new(session);
    }

    bool looking;
    async void LookAsync()
    {
        if (looking) return;
        looking = true;
        try
        {
            foreach (var (id, s) in shared.ToArray())
            {
                if (workers.TryGetValue(id, out var w) && w.Busy) { s.Size = -1; continue; } // we do this work ourselves and hear everything
                var past = await Task.Run(() =>
                {
                    s.File ??= Projects.FileOf(s.Session);
                    if (s.File is null) return null;
                    s.File.Refresh();
                    return s.File.Exists && (s.File.Length != s.Size || s.Open) ? Projects.Read(s.File, 1, 1_500_000) : null;
                });
                if (past is null || shared.GetValueOrDefault(id) != s || workers.TryGetValue(id, out w) && w.Busy) continue;
                var (first, before, ours) = (s.Size < 0, s.Open, past.last <= s.Ended.AddSeconds(2));
                (s.Size, s.Open, s.Last) = (past.size, past.open && !ours, past.last);
                // Claude wrote more to this talk: a process that is still open does not know that.
                if (!ours && w is not null && past.last > w.Last.AddSeconds(2)) Close(w);
                if (s.Open != before || !ours && !first) Post(id, new { outside = new { s.Open, said = past.said.LastOrDefault() } });
            }
            // The other program closed, or it went on to another talk. The second one we see only in the list.
            var again = open.Values.Any(w => w.Order is not null) && DateTime.UtcNow - listed > TimeSpan.FromSeconds(30) ? await OthersAsync() : null;
            foreach (var (id, wait) in open.ToArray())
                if (wait.Order is { } order && (!wait.Others.Any(Lives) || again is not null && !again.Any(o => o.Session.Equals(Text(order, "session"), StringComparison.OrdinalIgnoreCase)))) { open.Remove(id); Post(id, new { gone = "open " + id }); Say(id, order); }
            foreach (var (id, order) in held.ToArray())
                if (shared.GetValueOrDefault(id) is not { Open: true }) { held.Remove((id, order)); Say(id, order); }
        }
        finally { looking = false; }
    }

    readonly List<(string Id, JsonElement Order)> held = [];

    // ---------- is this talk open in another program? ----------
    // Claude Code has a documented list of all sessions with a running process: `claude agents --json`. A session can
    // be quiet and still be open there. We only tell the person. We never close another program.

    /// <summary>Another program with this talk. Without a process number it is a background session that Claude starts again by itself.</summary>
    sealed record Other(int? Pid, DateTime Start, string Session, bool Busy);
    /// <summary>A message that waits for your word or for the end of the other program. Without an order: you said "write anyway" for these programs.</summary>
    sealed record Wait(JsonElement? Order, Other[] Others);
    readonly Dictionary<string, Wait> open = [];
    readonly Dictionary<string, object> asking = [];
    readonly HashSet<string> blind = []; // people who heard already that we cannot look

    /// <summary>The same number can belong to a new program later, so the start time counts too.</summary>
    static bool Lives(Other o) => o.Pid is not { } pid || (Try(pid) is { } p && Started(p) == o.Start);
    static Process? Try(int pid) { try { return Process.GetProcessById(pid); } catch (Exception e) when (e is ArgumentException or InvalidOperationException) { return null; } }
    static DateTime? Started(Process p) { using (p) try { return p.HasExited ? null : p.StartTime; } catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { return DateTime.MinValue; } }

    Task<Other[]?>? list;
    DateTime listed;
    /// <summary>Many people can start at once, so one look is good for two seconds.</summary>
    Task<Other[]?> OthersAsync()
    {
        if (list is not null && DateTime.UtcNow - listed < TimeSpan.FromSeconds(2)) return list;
        listed = DateTime.UtcNow;
        return list = ReadOthersAsync();
    }

    /// <summary>null: we could not look. That is not the same as "nobody".</summary>
    async Task<Other[]?> ReadOthersAsync()
    {
        try
        {
            using var process = Process.Start(Info(home, ["agents", "--json"]))!;
            group.Add(process);
            process.StandardInput.Close();
            var errors = ReadEndAsync(process.StandardError);
            string text;
            try { text = await process.StandardOutput.ReadToEndAsync().WaitAsync(TimeSpan.FromSeconds(15)); }
            catch (TimeoutException) { process.Kill(entireProcessTree: true); return null; }
            if (JsonNode.Parse(text) is not JsonArray all) return null;
            List<Other> found = [];
            foreach (var one in all)
            {
                if ((string?)one?["sessionId"] is not { Length: > 0 } session) continue;
                var busy = (string?)one["status"] is "busy" or "waiting" || (string?)one["state"] is "working";
                if ((int?)one["pid"] is not { } pid) { if ((string?)one["state"] is "working" or "blocked") found.Add(new(null, default, session, busy)); continue; }
                if (Try(pid) is not { } p) continue;
                bool ours;
                try { ours = group.Has(p); } catch (Exception e) when (e is InvalidOperationException or System.ComponentModel.Win32Exception) { ours = false; }
                if (!ours && Started(p) is { } start) found.Add(new(pid, start, session, busy));
            }
            return [.. found];
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException or FormatException or IOException or System.ComponentModel.Win32Exception) { return null; }
    }

    /// <summary>Looks first, then writes. You can stop the message while we look.</summary>
    async void Say(string id, JsonElement m)
    {
        if (program is null || Text(m, "session") is not { Length: > 0 } session) { Write(id, m); return; }
        var order = m.Clone();
        if (Yes(m, "anyway")) { open[id] = new(null, open.GetValueOrDefault(id)?.Others ?? []); Write(id, order); return; }
        var mark = asking[id] = new object();
        var all = await OthersAsync();
        if (asking.GetValueOrDefault(id) != mark) return;
        asking.Remove(id);
        var others = all?.Where(o => o.Session.Equals(session, StringComparison.OrdinalIgnoreCase)).ToArray();
        if (others is { Length: 0 }) open.Remove(id);
        else if (others is null ? blind.Add(id) : open.GetValueOrDefault(id) is not { Order: null } known || others.Except(known.Others, Same).Any())
        {
            open[id] = new(order, others ?? [new(null, default, session, false)]);
            Post(id, new { open = new { sure = others is not null, busy = others?.Any(o => o.Busy) ?? false } });
            return;
        }
        Write(id, order);
    }
    static readonly IEqualityComparer<Other> Same = EqualityComparer<Other>.Create((a, b) => a!.Pid == b!.Pid && a.Start == b.Start && a.Session == b.Session, o => o.Pid ?? 0);

    sealed class Shared(string session)
    {
        public string Session => session;
        public FileInfo? File;
        public long Size = -1;
        public bool Open;
        public DateTime Last, Ended; // the last message, and the last moment when we wrote here ourselves
    }

    /// <summary>Is somebody working on this talk in Claude right now? Two programs must not write to one talk at the same time.</summary>
    bool Taken(string id, string session)
    {
        if (workers.TryGetValue(id, out var w) && w.Busy || Projects.FileOf(session) is not { } file || Projects.Read(file, 1, 1_500_000) is not { } past) return false;
        var s = shared.GetValueOrDefault(id);
        if (s is null || s.Session != session) shared[id] = s = new(session) { File = file };
        var ours = past.last <= s.Ended.AddSeconds(2);
        if (w is not null && !ours && past.last > w.Last.AddSeconds(2)) Close(w);
        return s.Open = past.open && !ours;
    }

    void Write(string id, JsonElement m)
    {
        if (program is null) { Post(id, new { failed = "missing" }); return; }
        if (Text(m, "session") is { Length: > 0 } talk && !Yes(m, "now") && !Yes(m, "anyway") && Taken(id, talk)) { held.Add((id, m.Clone())); Post(id, new { held = true }); return; }
        // Another job, other rules, another mode: the same talk goes on in a new process that knows them.
        var mode = modes.GetValueOrDefault(id, "manual");
        if (workers.TryGetValue(id, out var old) && !old.Busy && (Yes(m, "fresh") || old.Mode != mode)) Close(old);
        if (!workers.TryGetValue(id, out var w))
        {
            if (workers.Count >= AtTheSameTime && workers.Values.Where(w => !w.Busy).MinBy(w => w.Last) is { } free) Close(free);
            if (workers.Count >= AtTheSameTime) { waiting.Add((id, m.Clone())); Post(id, new { queued = true }); return; }
            var folder = Text(m, "folder") is { Length: > 0 } own ? own : home;
            if (!Directory.Exists(folder)) { Post(id, new { failed = "folder" }); return; }
            try { w = Open(id, folder, m, mode); }
            catch (Exception e) when (e is System.ComponentModel.Win32Exception or IOException) { Post(id, new { failed = e.Message }); return; }
        }
        w.Turns++;
        w.Last = DateTime.UtcNow;
        var line = new JsonObject { ["type"] = "user", ["message"] = new JsonObject { ["role"] = "user", ["content"] = Text(m, "text") } }.ToJsonString();
        _ = w.WriteAsync(line);
    }

    static bool Yes(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;
    static string[] List(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Array ? [.. v.EnumerateArray().Select(t => t.GetString()!)] : [];
    static string Text(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";

    Worker Open(string id, string folder, JsonElement m, string mode)
    {
        var key = desk.Open(id, List(m, "team"), List(m, "boards"));
        List<string> arguments = [
            "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
            "--permission-mode", mode, "--permission-prompt-tool", "mcp__residence__ask",
            "--mcp-config", desk.Config, "--append-system-prompt", Text(m, "about"),
        ];
        if (Text(m, "name") is { Length: > 0 } name) arguments.AddRange(["--name", name]);
        if (Text(m, "model") is { Length: > 0 } model) arguments.AddRange(["--model", model]);
        // Giving a task to a colleague is a message inside the game, so it needs no question.
        if (List(m, "team").Length > 0) arguments.AddRange(["--allowedTools", "mcp__residence__give_task"]);
        if (Text(m, "session") is { Length: > 0 } session)
        {
            arguments.AddRange(["--resume", session]);
            // What this talk cost before is not the cost of the game.
            if (Projects.Read(Projects.FileOf(session), 1, 1_500_000)?.cost is { } cost) Post(id, new { spent = cost });
        }
        var info = Info(folder, arguments);
        info.Environment["RESIDENCE_KEY"] = key;
        // You may take hours to answer: no limit for a silent line, and the question never goes to the background.
        info.Environment["MCP_TOOL_TIMEOUT"] = "86400000";
        info.Environment["CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT"] = "0";
        info.Environment["CLAUDE_CODE_MCP_AUTO_BACKGROUND_MS"] = "0";
        var w = workers[id] = new Worker(id, key, Process.Start(info)!) { Mode = mode };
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
                if (kind == "control_response")
                {
                    if ((string?)message["response"]?["request_id"] is { } change && w.Switches.TryGetValue(change, out var wait)) wait.TrySetResult((string?)message["response"]?["subtype"] == "success");
                    continue;
                }
                if (kind == "system") Check(w, message);
                if (kind == "result") w.Turns = Math.Max(0, w.Turns - 1);
                if (shared.TryGetValue(w.Id, out var s)) s.Ended = w.Last;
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
        if (waiting.Count > 0 && (workers.Count < AtTheSameTime || workers.Values.Any(o => !o.Busy))) { var next = waiting[0]; waiting.RemoveAt(0); Write(next.Id, next.Order); }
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
        held.RemoveAll(w => w.Id == id);
        asking.Remove(id);
        if (open.GetValueOrDefault(id) is { Order: not null }) open.Remove(id);
        if (workers.ContainsKey(id) && shared.TryGetValue(id, out var s)) s.Ended = DateTime.UtcNow.AddSeconds(3);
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
        look.Dispose();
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
        public string Mode = "manual";
        public readonly Dictionary<string, TaskCompletionSource<bool>> Switches = [];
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
