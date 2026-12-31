using System.Text.Json;
using System.Text.RegularExpressions;

namespace AgentResidence;

/// <summary>One project folder on this computer. `inside` is the name of the project in the list that has this folder in it.</summary>
record Project(string name, string path, string about, DateTime last, string inside = "");

/// <summary>One talk with Claude Code: its title, and the folder where it was opened. `from` is the name of another folder of the team, or empty.</summary>
record Talk(string id, string title, string folder, DateTime last, string from = "");

/// <summary>One message of a talk.</summary>
record Said(bool you, string text, DateTime time);

/// <summary>The end of a talk. `open` means that an answer is still on its way.</summary>
record Past(Said[] said, bool open, DateTime last, double? cost, long size);

/// <summary>
/// The projects that you opened with Claude Code. Claude Code keeps one folder for each of them. From there we
/// read only the path of the project. The list is shown to you and goes nowhere else.
/// </summary>
static partial class Projects
{
    static DirectoryInfo Home => new(Path.Combine(Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR") is { Length: > 0 } own ? own : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude"), "projects"));

    public static Project[] List()
    {
        var folder = Home;
        if (!folder.Exists) return [];
        Project[] all = [.. folder.EnumerateDirectories().Select(Find).OfType<Project>().DistinctBy(p => Clean(p.path).ToLowerInvariant()).OrderByDescending(p => p.last).Take(60)];
        return [.. all.Select(p => p with { inside = all.Where(o => o != p && Inside(o.path, p.path) && !General(o.path)).MaxBy(o => o.path.Length)?.name ?? "" })];
    }

    static Project? Find(DirectoryInfo folder)
    {
        try
        {
            var files = folder.GetFiles("*.jsonl").OrderByDescending(f => f.LastWriteTimeUtc).Take(3).ToArray();
            var path = files.Select(PathIn).FirstOrDefault(p => p is not null);
            // Copies that agents work in are not projects of their own.
            if (path is null || !Directory.Exists(path) || path.Contains(@"\.claude\") || path.StartsWith(Path.GetTempPath(), StringComparison.OrdinalIgnoreCase)) return null;
            return Read(path) with { last = files[0].LastWriteTimeUtc };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    // ---------- which folders belong to one team ----------
    // Yes: the chosen folder with its worktrees, every folder inside it, and the folders above it.
    // On the way up we stop at a general place (a drive, your home folder and everything above it, Documents, Desktop …)
    // and at a folder that is only a collection of projects.

    static string Clean(string path) => Path.TrimEndingDirectorySeparator(path.Replace('/', '\\'));
    static bool Same(string a, string b) => Clean(a).Equals(Clean(b), StringComparison.OrdinalIgnoreCase);
    /// <summary>With a separator at the end, so Shop2 is not inside Shop.</summary>
    static bool Inside(string parent, string path) => Clean(path).StartsWith(Clean(parent).TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase);

    static readonly string Me = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    static readonly string[] Places =
        [.. new[] { Environment.SpecialFolder.MyDocuments, Environment.SpecialFolder.DesktopDirectory, Environment.SpecialFolder.MyPictures, Environment.SpecialFolder.MyMusic, Environment.SpecialFolder.MyVideos, Environment.SpecialFolder.CommonDocuments, Environment.SpecialFolder.LocalApplicationData, Environment.SpecialFolder.ApplicationData }.Select(Environment.GetFolderPath)
            .Concat(new[] { "Documents", "Desktop", "Downloads", "OneDrive" }.Select(n => Path.Combine(Me, n))).Append(Environment.GetEnvironmentVariable("OneDrive") ?? "").Append(Path.GetTempPath()).Where(p => p.Length > 0)];
    static bool General(string path) => Path.GetPathRoot(path) is not { Length: > 0 } root || Same(root, path) || Same(Me, path) || Inside(path, Me) || Places.Any(p => Same(p, path));

    static bool Repository(string path) => Path.Exists(Path.Combine(path, ".git"));
    /// <summary>
    /// A folder that is no repository itself but holds two or more other projects: repositories, or folders with talks. One with the name of
    /// the folder in front, like shop-api in Shop, is a part of the same project and does not count.
    /// </summary>
    static bool Collection(string path, string below) => Directory.Exists(path) && !Repository(path) && Directory.EnumerateDirectories(path, "*", new EnumerationOptions())
        .Where(d => !Same(d, below) && !Path.GetFileName(d).StartsWith(Path.GetFileName(path), StringComparison.OrdinalIgnoreCase) && (Repository(d) || Directory.Exists(Path.Combine(Home.FullName, Code(d))))).Take(2).Count() == 2;

    static string[] Above(string path)
    {
        List<string> list = [];
        for (var below = path; !General(below) && Path.GetDirectoryName(below) is { } up && !General(up) && !Collection(up, below); below = up) list.Add(up);
        return [.. list];
    }

    /// <summary>The name that Claude Code gives to the folder of a project. Two paths can have the same name, so it only says where to look. Very long names are cut.</summary>
    static string Code(string path) => Regex.Replace(path, "[^a-zA-Z0-9]", "-") is { Length: > 200 } name ? name[..200] : Regex.Replace(path, "[^a-zA-Z0-9]", "-");

    const string Copies = @"\.claude\worktrees\";
    /// <summary>A worktree belongs to the folder that it is a copy of.</summary>
    static string Root(string folder) => Clean(folder) is var f && f.IndexOf(Copies, StringComparison.OrdinalIgnoreCase) is >= 0 and var i ? f[..i] : f;

    /// <summary>The talks of a whole team: first the chosen folder, then the other folders of the project. The newest first, with the titles that you see in Claude.</summary>
    public static Talk[] Talks(string path)
    {
        if (path.Length == 0 || !Home.Exists) return [];
        path = Clean(path);
        try
        {
            var (code, whole) = (Code(path), !General(path));
            var above = Above(path);
            string[] names = [.. above.Select(Code)];
            bool Of(string name, string of) => name.Equals(of, StringComparison.OrdinalIgnoreCase) || name.StartsWith(of + "--claude-worktrees-", StringComparison.OrdinalIgnoreCase) || of.Length == 200 && name.StartsWith(of, StringComparison.OrdinalIgnoreCase);
            // The real folder is in the first lines of each file. Titles are at the end, and only the talks that we show need one.
            var found = Home.EnumerateDirectories().Where(d => Of(d.Name, code) || whole && d.Name.StartsWith(code, StringComparison.OrdinalIgnoreCase) || names.Any(n => Of(d.Name, n)))
                .SelectMany(d => d.EnumerateFiles("*.jsonl")).Where(f => Guid.TryParse(Path.GetFileNameWithoutExtension(f.Name), out _)).AsParallel()
                .Select(f => (file: f, folder: FolderOf(f))).Where(t => t.folder is not null).Select(t => (t.file, folder: t.folder!, from: From(Root(t.folder!)))).Where(t => t.from is not null).AsEnumerable()
                .OrderByDescending(t => t.file.LastWriteTimeUtc).GroupBy(t => t.from!, StringComparer.OrdinalIgnoreCase).OrderBy(g => g.Key.Length > 0).ToArray();
            string? From(string root) => Same(root, path) ? "" : whole && Inside(path, root) ? Path.GetRelativePath(path, root) : above.FirstOrDefault(a => Same(a, root)) is { } up ? Path.GetFileName(up) : null;
            return [.. found.SelectMany(g => g.Take(40)).Take(100).AsParallel().AsOrdered().Select(t => TalkIn(t.file, t.folder) is { } talk ? talk with { from = t.from! } : null).OfType<Talk>()];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException || e is AggregateException { InnerException: IOException or UnauthorizedAccessException }) { return []; }
    }

    static string? FolderOf(FileInfo file) { try { return PathIn(file); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; } }

    /// <summary>The file of one talk. The name of a talk is always a Guid, so nothing else can be opened with it.</summary>
    public static FileInfo? FileOf(string session)
    {
        if (!Guid.TryParse(session, out var id) || !Home.Exists) return null;
        try { return Home.EnumerateDirectories().Select(d => new FileInfo(Path.Combine(d.FullName, id + ".jsonl"))).Where(f => f.Exists).MaxBy(f => f.LastWriteTimeUtc); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    /// <summary>The last messages of a talk, whoever wrote them: this game or Claude itself. Nothing is changed or sent.</summary>
    public static Past? Read(FileInfo? file, int most, long part = 6_000_000)
    {
        if (file is null) return null;
        file.Refresh();
        if (!file.Exists) return null;
        List<Said> said = [];
        var open = false;
        double? cost = null;
        DateTime last = default;
        try
        {
            using var stream = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            var cut = stream.Length > part;
            if (cut) stream.Seek(-part, SeekOrigin.End);
            using var reader = new StreamReader(stream);
            if (cut) reader.ReadLine();
            while (reader.ReadLine() is { } line)
            {
                if (!(line.Contains("\"type\":\"user\"") || line.Contains("\"type\":\"assistant\"") || line.Contains("\"type\":\"cost-state\""))) continue;
                try
                {
                    using var json = JsonDocument.Parse(line);
                    var m = json.RootElement;
                    var type = m.GetProperty("type").GetString();
                    if (type == "cost-state") { cost = m.GetProperty("totalCostUSD").GetDouble(); continue; }
                    if (type is not ("user" or "assistant") || Is(m, "isSidechain") || Is(m, "isMeta") || !m.TryGetProperty("message", out var message)) continue;
                    var time = m.TryGetProperty("timestamp", out var t) && t.TryGetDateTime(out var at) ? at.ToUniversalTime() : default;
                    if (time > last) last = time;
                    var text = TextIn(message, out var result);
                    if (type == "user")
                    {
                        open = !text.StartsWith("[Request interrupted");
                        if (result || text.StartsWith("[Request interrupted")) continue;
                        text = Notes().Replace(text, "").Trim();
                        if (text.Length == 0 || text[0] == '<' || Is(m, "isCompactSummary")) continue;
                    }
                    else open = !(message.TryGetProperty("stop_reason", out var stop) && stop.ValueKind == JsonValueKind.String && stop.GetString() is not ("tool_use" or "pause_turn"));
                    if (text.Length > 0) said.Add(new(type == "user", text.Length > 12000 ? text[..12000] + "…" : text, time));
                }
                catch (Exception e) when (e is JsonException or InvalidOperationException or KeyNotFoundException) { }
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
        // Nothing happened for a quarter of an hour: the program that worked on it is closed.
        return new([.. said.TakeLast(most)], open && DateTime.UtcNow - file.LastWriteTimeUtc < TimeSpan.FromMinutes(15), last, cost, file.Length);
    }

    static bool Is(JsonElement m, string name) => m.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.True;

    static string TextIn(JsonElement message, out bool result)
    {
        result = false;
        if (!message.TryGetProperty("content", out var content)) return "";
        if (content.ValueKind == JsonValueKind.String) return content.GetString()!;
        if (content.ValueKind != JsonValueKind.Array) return "";
        List<string> parts = [];
        foreach (var c in content.EnumerateArray())
        {
            var kind = c.TryGetProperty("type", out var k) ? k.GetString() : null;
            if (kind == "tool_result") result = true;
            if (kind == "text" && c.TryGetProperty("text", out var t)) parts.Add(t.GetString() ?? "");
        }
        return string.Join("\n\n", parts.Where(p => p.Trim().Length > 0)).Trim();
    }

    [GeneratedRegex(@"<(system-reminder|local-command-[a-z]+|command-[a-z]+|task-notification|ide_[a-z_]+)\b[^>]*>.*?</\1>", RegexOptions.Singleline)]
    private static partial Regex Notes();

    static Talk? TalkIn(FileInfo file, string folder)
    {
        try
        {
            if (!Directory.Exists(folder)) return null;
            using var stream = new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete);
            // Claude Code writes the title again and again, so the end of the file is enough.
            stream.Seek(Math.Max(0, stream.Length - 400_000), SeekOrigin.Begin);
            using var reader = new StreamReader(stream);
            string? own = null, made = null;
            while (reader.ReadLine() is { } line)
            {
                if (line.Length > 4000 || !line.Contains("-title\"")) continue;
                try
                {
                    using var json = JsonDocument.Parse(line);
                    if (json.RootElement.TryGetProperty("customTitle", out var c)) own = c.GetString();
                    else if (json.RootElement.TryGetProperty("aiTitle", out var a)) made = a.GetString();
                }
                catch (Exception e) when (e is JsonException or InvalidOperationException) { }
            }
            return (own ?? made ?? FirstWords(file)) is { Length: > 0 } title ? new(Path.GetFileNameWithoutExtension(file.Name), title.Length > 120 ? title[..120] : title, folder, file.LastWriteTimeUtc) : null;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return null; }
    }

    /// <summary>A talk without a title gets the first words that you wrote.</summary>
    static string? FirstWords(FileInfo file) => Read(file, 400, 300_000)?.said.FirstOrDefault(s => s.you)?.text.ReplaceLineEndings(" ") is { } text ? text.Length > 70 ? text[..69] + "…" : text : null;

    static string? PathIn(FileInfo file)
    {
        using var reader = new StreamReader(new FileStream(file.FullName, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete));
        for (var i = 0; i < 40 && reader.ReadLine() is { } line; i++)
        {
            if (!line.Contains("\"cwd\"")) continue;
            try
            {
                using var json = JsonDocument.Parse(line);
                if (json.RootElement.TryGetProperty("cwd", out var cwd) && cwd.ValueKind == JsonValueKind.String) return cwd.GetString();
            }
            catch (JsonException) { /* a line that is still being written */ }
        }
        return null;
    }

    public static Project Read(string path) => new(Path.GetFileName(path.TrimEnd('\\', '/')), path, About(path), DateTime.UtcNow);

    /// <summary>The first plain sentence of the README, as a start for the description.</summary>
    static string About(string path)
    {
        try
        {
            var file = Path.Combine(path, "README.md");
            if (!File.Exists(file)) return "";
            var line = File.ReadLines(file).Take(60).Select(l => l.Trim()).FirstOrDefault(l => l.Length > 30 && !Regex.IsMatch(l, @"^[#\[!<`|>*\-=]|https?:|\d+\.\d+\.\d+\.\d+"));
            return line is null ? "" : Regex.Replace(line, "[*_`]", "") is var plain && plain.Length > 220 ? plain[..220] : Regex.Replace(line, "[*_`]", "");
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return ""; }
    }
}
