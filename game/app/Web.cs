using System.Text.Json;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace AgentResidence;

/// <summary>
/// The real browser of the Patron: the computer on the desk (with tabs) and the television (one page).
/// It is separate from the game: its own folder, its own process, and no way from a web page into the game.
/// History and sign-ins stay in that folder on this computer. We never read the data of another browser.
/// </summary>
sealed class Web : IDisposable
{
    readonly Form window;
    readonly string folder, historyFile, tabsFile;
    readonly bool test;
    readonly Action<object> tell;
    readonly Action lookAround;

    public Web(Form window, string folder, bool test, Action<object> tell, Action lookAround)
    {
        (this.window, this.folder, this.test, this.tell, this.lookAround) = (window, folder, test, tell, lookAround);
        (historyFile, tabsFile) = (Path.Combine(folder, "history.jsonl"), Path.Combine(folder, "tabs.json"));
        keeping.Tick += async (_, _) => await KeepSignInsAsync();
    }

    const int MostTabs = 12;
    readonly Dictionary<string, Screen> screens = [];
    readonly System.Windows.Forms.Timer keeping = new() { Interval = 1500 };
    bool closing;
    Task<CoreWebView2Environment>? environment;

    sealed class Tab(WebView2 view)
    {
        static int count;
        public int Id { get; } = ++count;
        public WebView2 View => view;
        public CoreWebView2? Core => view.IsDisposed ? null : view.CoreWebView2;
        public string? Later, Name; // a tab of the last time. It is loaded when you open it
        public bool Loading, Waking;
        public bool Pictures;
        public string? Address, Title; // the page that is not in the history yet
    }

    sealed class Screen(string name)
    {
        public string Name => name;
        public List<Tab> Tabs = [];
        public Tab? Now;
        public Rectangle Place;
        public string Mode = "hidden"; // front, behind (it plays, and the game shows its pictures), hidden
        public double Volume = 1;
        public bool Watched, Filled, Typing; // Typing: you pressed F8 in this page, so it gets the keyboard back
    }

    Screen On(JsonElement m) => screens.TryGetValue(m.GetProperty("on").GetString()!, out var s) ? s : screens[m.GetProperty("on").GetString()!] = new(m.GetProperty("on").GetString()!);

    public async Task HearAsync(JsonElement m)
    {
        var act = m.GetProperty("act").GetString();
        if (act == "reset") { foreach (var old in screens.Values.ToArray()) Close(old); return; }
        if (act == "history") { tell(new { reply = m.GetProperty("reply").GetInt32(), data = History(m.GetProperty("find").GetString() ?? "") }); return; }
        if (act == "forget") { await ForgetAsync(m.GetProperty("all").GetBoolean()); return; }
        var s = On(m);
        var tab = m.TryGetProperty("tab", out var id) ? s.Tabs.FirstOrDefault(t => t.Id == id.GetInt32()) : s.Now;
        switch (act)
        {
            case "place":
                s.Place = new(m.GetProperty("x").GetInt32(), m.GetProperty("y").GetInt32(), Math.Max(1, m.GetProperty("w").GetInt32()), Math.Max(1, m.GetProperty("h").GetInt32()));
                s.Mode = m.GetProperty("mode").GetString()!;
                Arrange(s);
                break;
            case "go":
                if (Address(m.GetProperty("url").GetString() ?? "") is not { } address) break;
                if (tab is null) await AddAsync(s, address); else tab.Core?.Navigate(address);
                break;
            case "open": await OpenAsync(s, Address(m.GetProperty("url").GetString() ?? "") ?? "about:blank"); break;
            case "new": await AddAsync(s, Address(m.GetProperty("url").GetString() ?? "") ?? "about:blank"); break;
            case "select": if (tab is not null) { s.Now = tab; await WakeAsync(s, tab); Arrange(s); Say(s); } break;
            case "shut": if (tab is not null) Shut(s, tab); break;
            case "back": tab?.Core?.GoBack(); break;
            case "forward": tab?.Core?.GoForward(); break;
            case "reload": tab?.Core?.Reload(); break;
            case "volume": s.Volume = Math.Clamp(m.GetProperty("value").GetDouble(), 0, 1); if (s.Now is { } loud) await SoundAsync(s, loud); break;
            case "fill": await FillAsync(s, m.GetProperty("yes").GetBoolean()); break;
            case "watch": await WatchAsync(s, m.GetProperty("yes").GetBoolean()); break;
            case "resume": if (s.Typing && !test) s.Now?.View.Focus(); s.Typing = false; break;
            case "close": Close(s); break;
        }
    }

    /// <summary>What you type is an address or a search. Only normal web pages are opened.</summary>
    public static string? Address(string text)
    {
        text = text.Trim();
        if (text.Length == 0) return null;
        if (text == "about:blank") return text;
        if (Uri.TryCreate(text, UriKind.Absolute, out var full) && full.Scheme is "http" or "https") return full!.AbsoluteUri;
        if (!text.Contains(' '))
        {
            var here = text.StartsWith("localhost") || text.StartsWith("127.0.0.1");
            if ((here || text.Contains('.')) && Uri.TryCreate((here ? "http://" : "https://") + text, UriKind.Absolute, out var site) && !text.EndsWith('.')) return site.AbsoluteUri;
        }
        return "https://www.google.com/search?q=" + Uri.EscapeDataString(text);
    }

    async Task<Tab?> AddAsync(Screen s, string? address)
    {
        if (s.Tabs.Count >= MostTabs) return null;
        var tab = new Tab(new WebView2 { Visible = false, Bounds = s.Place, DefaultBackgroundColor = Color.White });
        s.Tabs.Add(tab);
        s.Now = tab;
        await WakeAsync(s, tab);
        Arrange(s);
        if (address is not null) tab.Core?.Navigate(address);
        Say(s);
        return tab;
    }

    /// <summary>The tabs of the last time come back. Only the open one is loaded now, the others when you click them.</summary>
    async Task OpenAsync(Screen s, string home)
    {
        var old = s.Tabs.Count == 0 && s.Name == "pc" ? ReadTabs() : [];
        if (old.Length == 0) { await AddAsync(s, home); return; }
        foreach (var t in old) s.Tabs.Add(new Tab(new WebView2 { Visible = false, Bounds = s.Place, DefaultBackgroundColor = Color.White }) { Later = t.Url, Name = t.Title });
        s.Now = s.Tabs[Math.Max(0, Array.FindIndex(old, t => t.On))];
        await WakeAsync(s, s.Now);
        Arrange(s);
        Say(s);
    }

    async Task WakeAsync(Screen s, Tab tab)
    {
        if (tab.Core is not null || tab.Waking) return;
        tab.Waking = true;
        var view = tab.View;
        // A test window lies outside the desktop, so Windows says that nobody sees it.
        environment ??= CoreWebView2Environment.CreateAsync(null, Path.Combine(folder, "profile"), new CoreWebView2EnvironmentOptions(test ? "--disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion --mute-audio" : ""));
        window.Controls.Add(view);
        view.KeyDown += (_, e) => { if (e.KeyData == Keys.F8) { e.Handled = s.Typing = true; lookAround(); } }; // the only key that the game takes from a page
        await view.EnsureCoreWebView2Async(await environment);
        if (view.IsDisposed) return;
        var core = view.CoreWebView2;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsWebMessageEnabled = false;
        core.NavigationStarting += (_, e) => { if (!Allowed(e.Uri)) e.Cancel = true; else { tab.Loading = true; Say(s); } };
        core.NavigationCompleted += async (_, _) => { tab.Loading = false; Say(s); keeping.Stop(); keeping.Start(); await SoundAsync(s, tab); if (s.Filled && tab == s.Now) await FillAsync(s, true); };
        core.SourceChanged += async (_, _) => { tab.Later = null; Say(s); await RememberAsync(tab); };
        core.HistoryChanged += (_, _) => Say(s);
        core.DocumentTitleChanged += (_, _) => { if (tab.Address == core.Source) tab.Title = core.DocumentTitle; Say(s); };
        core.IsDocumentPlayingAudioChanged += (_, _) => Say(s);
        core.ContainsFullScreenElementChanged += (_, _) => Say(s);
        core.WindowCloseRequested += (_, _) => Shut(s, tab);
        core.ProcessFailed += (_, e) => { if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) core.Reload(); };
        core.NewWindowRequested += async (_, e) =>
        {
            e.Handled = true;
            if (s.Name == "tv") { if (Allowed(e.Uri)) core.Navigate(e.Uri); return; }
            using var later = e.GetDeferral(); // a sign-in window must know the page that opened it
            if (await AddAsync(s, null) is { } next) e.NewWindow = next.Core;
        };
        if (tab.Later is { } later) core.Navigate(later);
        if (s.Watched) await StartPicturesAsync(s, tab);
    }

    static bool Allowed(string address) => address.StartsWith("https://") || address.StartsWith("http://") || address.StartsWith("about:") || address.StartsWith("blob:") || address.StartsWith("data:");

    void Arrange(Screen s)
    {
        foreach (var t in s.Tabs)
        {
            var show = t == s.Now && s.Mode != "hidden";
            if (show) { t.View.Bounds = s.Place; if (s.Mode == "front") t.View.BringToFront(); else t.View.SendToBack(); }
            if (t.View.Visible != show) t.View.Visible = show;
        }
        if (screens.TryGetValue("tv", out var tv) && s != tv && tv.Mode == "front") tv.Now?.View.BringToFront(); // the small television stays on top
    }

    void Say(Screen s)
    {
        if (s.Name == "pc" && !closing) WriteTabs(s);
        if (s.Now is not { Core: { } core } now) { if (s.Tabs.Count == 0) tell(new { web = s.Name, @event = new { tabs = Array.Empty<object>() } }); return; }
        tell(new
        {
            web = s.Name,
            @event = new
            {
                tabs = s.Tabs.Select(t => new { id = t.Id, title = t.Core?.DocumentTitle ?? t.Name, on = t == now, sound = t.Core?.IsDocumentPlayingAudio ?? false }),
                url = core.Source == "about:blank" ? "" : core.Source, title = core.DocumentTitle, loading = now.Loading, back = core.CanGoBack, forward = core.CanGoForward, full = core.ContainsFullScreenElement,
            },
        });
    }

    async void Shut(Screen s, Tab tab)
    {
        var i = s.Tabs.IndexOf(tab);
        if (i < 0) return;
        s.Tabs.RemoveAt(i);
        window.Controls.Remove(tab.View);
        tab.View.Dispose();
        if (s.Now == tab) s.Now = s.Tabs.ElementAtOrDefault(Math.Max(0, i - 1));
        if (!closing && s.Now is { } next) await WakeAsync(s, next);
        Arrange(s);
        Say(s);
    }

    void Close(Screen s)
    {
        s.Mode = "hidden"; s.Watched = s.Filled = false;
        var was = closing;
        closing = true; // the list of the open tabs stays in the file
        foreach (var t in s.Tabs.ToArray()) Shut(s, t);
        closing = was;
    }

    // ---------- the television ----------
    /// <summary>YouTube has its own volume, other pages have simple video elements.</summary>
    async Task SoundAsync(Screen s, Tab tab)
    {
        var v = s.Volume.ToString(System.Globalization.CultureInfo.InvariantCulture);
        await RunAsync(tab, $$"""(() => { const v = {{v}}, set = () => { const p = document.getElementById('movie_player'); if (p?.setVolume) { p.setVolume(v * 100); if (v > 0) p.unMute?.() } else for (const m of document.querySelectorAll('video, audio')) m.volume = v }; set(); window.residenceSound = set; if (!window.residenceHears) { window.residenceHears = true; document.addEventListener('playing', () => window.residenceSound(), true) } })()""");
    }

    /// <summary>
    /// In the small window and on the wall only the video is shown, not the page around it. A page may go to full screen only
    /// after a click of the person, so we make the page bigger until the video fills the window.
    /// </summary>
    async Task FillAsync(Screen s, bool yes)
    {
        s.Filled = yes;
        if (s.Now is { } tab) await RunAsync(tab, $$"""
            (() => {
              const root = document.documentElement; clearInterval(window.residenceFill); const plain = () => { root.style.transform = root.style.transformOrigin = root.style.overflow = '' }; plain();
              if (!{{(yes ? "true" : "false")}}) return;
              const fit = () => {
                if (document.fullscreenElement) return plain();
                const all = [...document.querySelectorAll('video')].filter(v => v.offsetWidth > 80).sort((a, b) => b.offsetWidth - a.offsetWidth)[0], v = all?.closest('#movie_player') ?? all; if (!v) return plain();
                const old = root.style.transform; root.style.transform = ''; root.style.overflow = 'hidden'; if (scrollY) scrollTo(0, 0);
                const b = v.getBoundingClientRect(), k = Math.min(innerWidth / b.width, innerHeight / b.height), now = `translate(${(innerWidth - b.width * k) / 2}px, ${(innerHeight - b.height * k) / 2}px) scale(${k}) translate(${-b.x}px, ${-b.y}px)`;
                root.style.transformOrigin = '0 0'; root.style.transform = now;
              };
              fit(); window.residenceFill = setInterval(fit, 500);
            })()
            """);
    }

    async Task RunAsync(Tab tab, string script)
    {
        if (tab.Core is not { } core) return;
        try { var said = await core.CallDevToolsProtocolMethodAsync("Runtime.evaluate", JsonSerializer.Serialize(new { expression = script, userGesture = true, awaitPromise = true })); if (test && said.Contains("exception")) tell(new { web = "note", said }); }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or InvalidOperationException or ObjectDisposedException) { } // the page is gone already
    }

    /// <summary>Small pictures for the television on the wall, only while somebody can see it.</summary>
    async Task WatchAsync(Screen s, bool yes)
    {
        if (s.Watched == yes) return;
        s.Watched = yes;
        if (s.Now is not { } tab) return;
        if (yes) await StartPicturesAsync(s, tab);
        else if (tab.Core is { } core) await core.CallDevToolsProtocolMethodAsync("Page.stopScreencast", "{}");
    }

    async Task StartPicturesAsync(Screen s, Tab tab)
    {
        if (tab.Core is not { } core) return;
        if (!tab.Pictures)
        {
            tab.Pictures = true;
            core.GetDevToolsProtocolEventReceiver("Page.screencastFrame").DevToolsProtocolEventReceived += async (_, e) =>
            {
                using var frame = JsonDocument.Parse(e.ParameterObjectAsJson);
                if (s.Watched && s.Now == tab) tell(new { web = s.Name, frame = frame.RootElement.GetProperty("data").GetString() });
                await Task.Delay(50); // about 15 pictures in a second are enough for the wall
                if (!tab.View.IsDisposed) await core.CallDevToolsProtocolMethodAsync("Page.screencastFrameAck", $$"""{"sessionId":{{frame.RootElement.GetProperty("sessionId").GetInt32()}}}""");
            };
        }
        await core.CallDevToolsProtocolMethodAsync("Page.startScreencast", """{"format":"jpeg","quality":70,"maxWidth":960,"maxHeight":540}""");
    }

    // ---------- history ----------
    /// <summary>WebView2 has no history list for us, so we write one line for each page.</summary>
    async Task RememberAsync(Tab tab)
    {
        Write(tab); // you left the page before this one very fast
        if (tab.Core is not { } core) return;
        var address = core.Source;
        if (!address.StartsWith("http")) return;
        (tab.Address, tab.Title) = (address, "");
        await Task.Delay(1500); // the title comes a little later
        if (tab.Address == address && !tab.View.IsDisposed) { tab.Title = core.DocumentTitle; Write(tab); }
    }

    void Write(Tab tab)
    {
        if (tab.Address is not { } address) return;
        tab.Address = null;
        Directory.CreateDirectory(folder);
        File.AppendAllText(historyFile, JsonSerializer.Serialize(new { t = DateTimeOffset.Now.ToUnixTimeMilliseconds(), title = tab.Title, url = address }) + "\n");
    }

    object[] History(string find)
    {
        if (!File.Exists(historyFile)) return [];
        var list = new List<object>();
        var last = "";
        foreach (var line in File.ReadLines(historyFile).Reverse())
        {
            JsonElement e;
            try { e = JsonDocument.Parse(line).RootElement; } catch (JsonException) { continue; }
            var (url, title) = (e.GetProperty("url").GetString()!, e.GetProperty("title").GetString()!);
            if (url == last || find.Length > 0 && !url.Contains(find, StringComparison.CurrentCultureIgnoreCase) && !title.Contains(find, StringComparison.CurrentCultureIgnoreCase)) continue;
            last = url;
            list.Add(new { t = e.GetProperty("t").GetInt64(), title, url });
            if (list.Count == 300) break;
        }
        return [.. list];
    }

    /// <summary>`all` also signs you out everywhere and deletes the cookies of this browser.</summary>
    async Task ForgetAsync(bool all)
    {
        if (File.Exists(historyFile)) File.Delete(historyFile);
        if (screens.Values.SelectMany(s => s.Tabs).FirstOrDefault(t => t.Core is not null)?.Core is not { } core) return;
        if (all) await core.Profile.ClearBrowsingDataAsync();
        else await core.Profile.ClearBrowsingDataAsync(CoreWebView2BrowsingDataKinds.BrowsingHistory);
    }

    // ---------- the next day ----------
    /// <summary>
    /// Google, GitHub and most other sites keep you signed in for weeks, and that stays in the folder of this browser.
    /// Some sites forget you when a browser closes. You asked to stay signed in, so these cookies live 30 days here.
    /// They stay inside the profile, where the browser locks them with your Windows account. We never look at their values.
    /// </summary>
    async Task KeepSignInsAsync()
    {
        keeping.Stop();
        if (screens.Values.SelectMany(s => s.Tabs).FirstOrDefault(t => t.Core is not null)?.Core is not { } core) return;
        try
        {
            foreach (var cookie in await core.CookieManager.GetCookiesAsync(null))
                if (cookie.IsSession) { cookie.Expires = DateTime.Now.AddDays(30); core.CookieManager.AddOrUpdateCookie(cookie); }
        }
        catch (Exception e) when (e is System.Runtime.InteropServices.COMException or InvalidOperationException or ArgumentException) { } // the page is gone already
    }

    /// <summary>The window waits for this before it closes, but not long.</summary>
    public async Task LeaveAsync()
    {
        if (screens.Values.All(s => s.Tabs.Count == 0)) return;
        await Task.WhenAny(KeepSignInsAsync(), Task.Delay(2000));
    }

    record Saved(string Url, string Title, bool On);

    void WriteTabs(Screen s)
    {
        Saved[] list = [.. s.Tabs.Select(t => new Saved(t.Later ?? t.Core?.Source ?? "", t.Core?.DocumentTitle ?? t.Name ?? "", t == s.Now)).Where(t => t.Url.StartsWith("http"))];
        Directory.CreateDirectory(folder);
        File.WriteAllText(tabsFile, JsonSerializer.Serialize(list));
    }

    Saved[] ReadTabs()
    {
        try { return File.Exists(tabsFile) ? [.. (JsonSerializer.Deserialize<Saved[]>(File.ReadAllText(tabsFile)) ?? []).Where(t => t.Url?.StartsWith("http") == true).Take(MostTabs)] : []; }
        catch (Exception e) when (e is JsonException or IOException) { return []; }
    }

    /// <summary>Only for tests: what is on the screen of the browser.</summary>
    public async Task PictureAsync(string on, Stream file)
    {
        if (screens.TryGetValue(on, out var s) && s.Now is { } tab && tab.Core is { } core) await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
    }

    public void Focus(string on) => screens[on].Now?.View.Focus();

    public CoreWebView2 PageOf(string on) => screens[on].Now!.Core!;

    public void Dispose() { closing = true; keeping.Dispose(); foreach (var s in screens.Values) Close(s); }
}
