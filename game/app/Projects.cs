using System.Text.Json;
using System.Text.RegularExpressions;

namespace AgentResidence;

/// <summary>One project folder on this computer.</summary>
record Project(string name, string path, string about, DateTime last);

/// <summary>
/// The projects that you opened with Claude Code. Claude Code keeps one folder for each of them. From there we
/// read only the path of the project. The list is shown to you and goes nowhere else.
/// </summary>
static class Projects
{
    public static Project[] List()
    {
        var home = Environment.GetEnvironmentVariable("CLAUDE_CONFIG_DIR") is { Length: > 0 } own ? own : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), ".claude");
        var folder = new DirectoryInfo(Path.Combine(home, "projects"));
        if (!folder.Exists) return [];
        return [.. folder.EnumerateDirectories().Select(Find).OfType<Project>().DistinctBy(p => p.path.ToLowerInvariant()).OrderByDescending(p => p.last).Take(60)];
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
