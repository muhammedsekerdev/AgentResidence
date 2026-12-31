using System.Text.RegularExpressions;
using System.Reflection;
using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgentResidence;

static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        var options = Options.Read(args);
        try { CoreWebView2Environment.GetAvailableBrowserVersionString(); }
        catch (WebView2RuntimeNotFoundException)
        {
            MessageBox.Show("This computer needs the Microsoft Edge WebView2 Runtime.\nhttps://developer.microsoft.com/microsoft-edge/webview2/", "AgentResidence");
            return 1;
        }
        using var window = new MainWindow(options);
        Application.Run(window);
        return window.ExitCode;
    }
}

/// <summary>Options for development. A normal start needs none of them.</summary>
record Options(string? ShotFolder, string Query, string Gpu, string? WebFolder, string? Claude, Size Size, bool Unlimited, string? Home)
{
    public static Options Read(string[] args)
    {
        string? Value(string name) => Array.IndexOf(args, name) is >= 0 and var i && i + 1 < args.Length ? args[i + 1] : null;
        var size = (Value("--size") ?? "1600x900").Split('x').Select(int.Parse).ToArray();
        return new(Value("--shot"), Value("--query") ?? "", Value("--gpu") ?? "high", Value("--web"), Value("--claude"), new Size(size[0], size[1]), args.Contains("--unlimited"), Value("--home"));
    }
}

sealed class MainWindow : Form
{
    const string Home = "https://residence.local/";
    string Folder => options.ShotFolder ?? options.Home ?? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "AgentResidence");
    string TeamFile => Path.Combine(Folder, "team.json");
    string UnlimitedFile => Path.Combine(Folder, "unlimited");
    WebView2 view = new() { Dock = DockStyle.Fill };
    CoreWebView2Environment? browser;
    readonly Options options;
    Agents? agents;
    Web? web;
    OnlineLink? online;
    public int ExitCode { get; private set; }

    public MainWindow(Options options)
    {
        this.options = options;
        Text = "AgentResidence";
        BackColor = Color.FromArgb(24, 22, 32);
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = options.Size;
        if (options.ShotFolder is not null) { StartPosition = FormStartPosition.Manual; Location = new Point(-9000, -9000); ShowInTaskbar = false; AutoScaleMode = AutoScaleMode.None; ClientSize = options.Size; }
        Controls.Add(view);
        Shown += async (_, _) => await OpenAsync();
        var left = false;
        FormClosing += async (_, e) =>
        {
            if (left) return;
            if (!MayClose()) { e.Cancel = true; return; }
            if (web is null) return;
            e.Cancel = left = true; // the browser keeps your sign-ins first
            Hide();
            await web.LeaveAsync();
            Close();
        };
        FormClosed += (_, _) => { online?.Dispose(); web?.Dispose(); agents?.Dispose(); };
    }

    /// <summary>A test window must not take the keyboard from the person.</summary>
    protected override bool ShowWithoutActivation => options.ShotFolder is not null;

    async Task OpenAsync()
    {
        var flags = options.Gpu == "low" ? "--force_low_power_gpu" : "--force_high_performance_gpu";
        if (options.ShotFolder is not null) flags += " --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion --use-fake-device-for-media-stream --use-fake-ui-for-media-stream --autoplay-policy=no-user-gesture-required"; // a pretend microphone that beeps
        var unlimited = options.Unlimited || File.Exists(UnlimitedFile);
        if (unlimited) flags += " --disable-frame-rate-limit --disable-gpu-vsync";
        var data = options.ShotFolder is null
            ? Path.Combine(Folder, "WebView2")
            : Path.Combine(options.ShotFolder, $"profile-{options.Gpu}{(unlimited ? "-unlimited" : "")}");
        var environment = await CoreWebView2Environment.CreateAsync(null, data, new CoreWebView2EnvironmentOptions(flags));
        browser = environment;
        await view.EnsureCoreWebView2Async(environment);
        var page = view.CoreWebView2;
        page.Settings.AreDefaultContextMenusEnabled = false;
        page.Settings.IsStatusBarEnabled = false;
        page.Settings.AreBrowserAcceleratorKeysEnabled = false; // Ctrl is the key for crouching, so Ctrl+R or Ctrl+P must do nothing
        page.Settings.IsZoomControlEnabled = false;
        page.Settings.AreDevToolsEnabled = options.ShotFolder is not null || System.Diagnostics.Debugger.IsAttached;

        // Every file comes from this program. The page cannot reach the internet.
        page.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
        page.WebResourceRequested += (_, e) => e.Response = Serve(environment, e.Request.Uri);
        page.NavigationStarting += (_, e) => e.Cancel = !e.Uri.StartsWith(Home);
        page.NewWindowRequested += (_, e) => e.Handled = true;
        page.WebMessageReceived += async (_, e) => await HearAsync(e.WebMessageAsJson);
        page.Navigate(Home + "index.html?" + options.Query + (unlimited ? "&unlimited" : ""));
    }

    CoreWebView2WebResourceResponse Serve(CoreWebView2Environment environment, string address)
    {
        Stream? body = null;
        var path = address.StartsWith(Home) ? Uri.UnescapeDataString(new Uri(address).AbsolutePath.TrimStart('/')) : "";
        if (path.Length > 0 && !path.Contains(".."))
            body = path.StartsWith("data/") ? OwnFile(path[5..])
                : options.WebFolder is { } folder && !path.StartsWith("three/") && File.Exists(Path.Combine(folder, path))
                ? new MemoryStream(File.ReadAllBytes(Path.Combine(folder, path)))
                : Assembly.GetExecutingAssembly().GetManifestResourceStream("web/" + path);
        var type = Path.GetExtension(path) switch
        {
            ".html" => "text/html; charset=utf-8", ".js" => "text/javascript; charset=utf-8", ".css" => "text/css; charset=utf-8",
            ".json" => "application/json", ".png" => "image/png", ".jpg" => "image/jpeg", ".webp" => "image/webp", _ => "application/octet-stream",
        };
        return body is null
            ? environment.CreateWebResourceResponse(null, 404, "Not found", "")
            : environment.CreateWebResourceResponse(body, 200, "OK", $"Content-Type: {type}\nCache-Control: no-store");
    }

    /// <summary>F8 in a web page. It counts as a key of the game, because only then the game may take the mouse. The page waits for the end of its key event, so this comes after it.</summary>
    void LookAround() => BeginInvoke(async () =>
    {
        try { await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Runtime.evaluate", "{\"expression\":\"residence.gadgets.toggle()\",\"userGesture\":true}"); }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or InvalidOperationException) { } // the window closes
    });

    /// <summary>The browser part reads the frame limit only when it starts, so it starts again here.</summary>
    async Task ChangeLimitAsync()
    {
        Directory.CreateDirectory(Folder);
        if (File.Exists(UnlimitedFile)) File.Delete(UnlimitedFile); else await File.WriteAllTextAsync(UnlimitedFile, "");
        var closed = new TaskCompletionSource();
        browser!.BrowserProcessExited += (_, _) => closed.TrySetResult();
        Controls.Remove(view);
        view.Dispose();
        await Task.WhenAny(closed.Task, Task.Delay(5000));
        view = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(view);
        await OpenAsync();
    }

    /// <summary>Files that the game made on this computer: the team, and the light of the rooms.</summary>
    MemoryStream? OwnFile(string name)
    {
        var file = name == "team.json" ? TeamFile : LightFile(name);
        return file is not null && File.Exists(file) ? new MemoryStream(File.ReadAllBytes(file)) : null;
    }

    string? LightFile(string name) => Regex.IsMatch(name, "^light/[a-z0-9-]+\\.(webp|bin)$") ? Path.Combine(Folder, name) : null;

    /// <summary>The people stay on this computer. The file before this one is kept too.</summary>
    void SaveTeam(string json)
    {
        using (JsonDocument.Parse(json)) { }
        Directory.CreateDirectory(Folder);
        var fresh = TeamFile + ".new";
        File.WriteAllText(fresh, json);
        if (File.Exists(TeamFile)) File.Replace(fresh, TeamFile, TeamFile + ".old"); else File.Move(fresh, TeamFile);
    }

    /// <summary>The agents start only when the game needs them.</summary>
    Agents Agents()
    {
        if (agents is not null) return agents;
        var home = Path.Combine(Folder, "office"); // the head coordinator works here, not in a project
        Directory.CreateDirectory(home);
        return agents = new Agents(home, options.Claude, message => { if (IsHandleCreated && !IsDisposed) BeginInvoke(() => Send(message)); });
    }

    void Send(object message) { if (!view.IsDisposed && view.CoreWebView2 is { } page) page.PostWebMessageAsJson(JsonSerializer.Serialize(message)); }

    string closeQuestion = "";
    bool MayClose() => options.ShotFolder is not null || agents is not { Working: > 0 } || closeQuestion.Length == 0
        || MessageBox.Show(this, closeQuestion, "AgentResidence", MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2) == DialogResult.Yes;

    Project? AskFolder(string title)
    {
        using var dialog = new FolderBrowserDialog { Description = title, UseDescriptionForTitle = true };
        return dialog.ShowDialog(this) == DialogResult.OK ? Projects.Read(dialog.SelectedPath) : null;
    }

    /// <summary>In shot mode the page says when a picture is ready, and when the test is over.</summary>
    async Task HearAsync(string json)
    {
        var message = JsonDocument.Parse(json).RootElement;
        if (message.GetProperty("type").GetString() == "limit") { BeginInvoke(async () => await ChangeLimitAsync()); return; }
        if (message.GetProperty("type").GetString() == "save") { SaveTeam(message.GetProperty("data").GetString()!); return; }
        if (message.GetProperty("type").GetString() == "light" && LightFile("light/" + message.GetProperty("name").GetString()) is { } light)
        {
            Directory.CreateDirectory(Path.GetDirectoryName(light)!);
            File.WriteAllBytes(light, message.GetProperty("data").GetBytesFromBase64());
            return;
        }
        if (message.GetProperty("type").GetString() == "agent") { Agents().Hear(message); return; }
        if (message.GetProperty("type").GetString() == "web") { await (web ??= new Web(this, Path.Combine(Folder, "Browser"), options.ShotFolder is not null, Send, LookAround)).HearAsync(message); return; }
        if (message.GetProperty("type").GetString() == "online") { (online ??= new OnlineLink(Folder, m => { if (IsHandleCreated && !IsDisposed) BeginInvoke(() => Send(m)); })).Hear(message); return; }
        if (message.GetProperty("type").GetString() == "focus") { if (options.ShotFolder is null) view.Focus(); return; }
        if (message.GetProperty("type").GetString() == "words") { closeQuestion = message.GetProperty("close").GetString() ?? ""; return; }
        if (message.GetProperty("type").GetString() == "talks")
        {
            var place = message.GetProperty("folder").GetString() is { Length: > 0 } project ? project : Path.Combine(Folder, "office");
            Send(new { reply = message.GetProperty("reply").GetInt32(), data = await Task.Run(() => Projects.Talks(place)) });
            return;
        }
        if (message.GetProperty("type").GetString() == "past")
        {
            var (session, size) = (message.GetProperty("session").GetString()!, message.GetProperty("size").GetInt64());
            // Only when there is something new, because a long talk is a big file.
            Send(new { reply = message.GetProperty("reply").GetInt32(), data = await Task.Run(() => Projects.FileOf(session) is { } file && file.Length != size ? Projects.Read(file, 60) : null) });
            return;
        }
        if (message.GetProperty("type").GetString() == "design")
        {
            Send(new { reply = message.GetProperty("reply").GetInt32(), data = await Agents().OnceAsync(message.GetProperty("system").GetString()!, message.GetProperty("text").GetString()!) });
            return;
        }
        if (message.GetProperty("type").GetString() is "claude" or "loads")
        {
            object found = message.GetProperty("type").GetString() == "claude" ? await Agents().CheckAsync() : AgentResidence.Agents.Loads(message.GetProperty("folder").GetString()!);
            Send(new { reply = message.GetProperty("reply").GetInt32(), data = found });
            return;
        }
        if (message.GetProperty("type").GetString() is "projects" or "folder")
        {
            object? found = message.GetProperty("type").GetString() == "projects" ? await Task.Run(Projects.List) : AskFolder(message.GetProperty("title").GetString() ?? "");
            view.CoreWebView2.PostWebMessageAsJson(JsonSerializer.Serialize(new { reply = message.GetProperty("reply").GetInt32(), data = found }));
            return;
        }
        if (options.ShotFolder is not { } folder) return;
        switch (message.GetProperty("type").GetString())
        {
            case "shot":
                await using (var file = File.Create(Path.Combine(folder, Path.GetFileName(message.GetProperty("name").GetString()!) + ".png")))
                    if (message.TryGetProperty("of", out var of)) await web!.PictureAsync(of.GetString()!, file);
                    else await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
                view.CoreWebView2.PostWebMessageAsString("shot-done");
                break;
            case "front": Activate(); if (message.TryGetProperty("of", out var on)) web!.Focus(on.GetString()!); else view.Focus(); break;
            case "input": // a real key or mouse movement, for tests
                await (message.TryGetProperty("of", out var other) ? web!.PageOf(other.GetString()!) : view.CoreWebView2).CallDevToolsProtocolMethodAsync(message.GetProperty("method").GetString()!, message.GetProperty("data").GetRawText());
                break;
            case "file":
                await File.WriteAllBytesAsync(Path.Combine(folder, Path.GetFileName(message.GetProperty("name").GetString()!)), message.GetProperty("data").GetBytesFromBase64());
                break;
            case "log":
                File.AppendAllText(Path.Combine(folder, "log.txt"), message.GetProperty("text").GetString() + Environment.NewLine);
                break;
            case "end":
                ExitCode = message.TryGetProperty("ok", out var ok) && !ok.GetBoolean() ? 1 : 0;
                Close();
                break;
        }
    }
}
