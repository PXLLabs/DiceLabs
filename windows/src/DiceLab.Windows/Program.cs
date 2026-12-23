// DiceLabs for Windows: a locked-down native window around the Lab.
//
// Security design (defence in depth), matching the Mac app where Windows allows:
//  1. The Lab's three files are compiled INTO this program (Generated/WebAssets.g.cs) and served
//     from memory on a private "dicelab://app/" address. Nothing is read from disk or the internet
//     to show the page. Each file's SHA-256 is checked at launch; on any mismatch nothing loads.
//  2. A strict Content-Security-Policy is sent as a header AND a <meta> tag (the same rules as the
//     Mac app): scripts only from the bundled files, no network, frames, plugins or forms.
//  3. Every request the page makes passes through this program first. Only dicelab://app/ files
//     are answered; anything else (http, https, file, ...) gets a refusal and never reaches the
//     network. The page's network proxy also points at a dead local port, so a request that ever
//     slipped past would still fail (fail closed).
//  4. Navigation is locked to dicelab://app/: other addresses, frames, pop-ups, downloads, links
//     to other apps, dropped files and every permission (camera, location, notifications, ...)
//     are refused. There is NO bridge from page JavaScript to Windows (host objects and web
//     messages are off), developer tools are off, and the right-click menu offers only
//     Cut/Copy/Paste/Select All/Undo/Redo.
//  5. Private (InPrivate) web view: no cookies, storage, history or cache kept on disk.
//  6. Process hardening: the current folder is removed from the DLL search path, and legacy
//     add-in DLLs and DLLs from network shares or low-integrity folders are refused.
//  7. Signed Lab updates (File > Install Lab Update...), exactly as on the Mac: a .dicelab file is
//     used only if its Ed25519 signature checks out against the public key compiled into this
//     program, it names this app, it holds exactly the three Lab files with matching SHA-256, and
//     its update number is higher than the Lab in use and not below the newest update ever
//     installed. An update replaces only the page files; everything above stays fixed in the
//     program. The accepted file is kept in %LOCALAPPDATA%\DiceLab and checked again at every launch.
//
// What Windows does differently from the Mac app: there is no App Sandbox around the program itself
// (the web view's page processes run in Microsoft Edge's own sandbox), and the program is not code
// signed, so Windows SmartScreen warns the first time it is opened.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using static DiceLab.Native;

namespace DiceLab;

static class Program
{
    [STAThread]
    static int Main()
    {
        // WebView2 reads these from the environment and they would override the app's own
        // settings (extra browser switches such as remote debugging, another browser folder,
        // another data folder). Clear them for this process before WebView2 starts.
        foreach (var name in new[] { "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "WEBVIEW2_BROWSER_EXECUTABLE_FOLDER",
                                     "WEBVIEW2_USER_DATA_FOLDER", "WEBVIEW2_RELEASE_CHANNEL_PREFERENCE",
                                     "WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER", "WEBVIEW2_WAIT_FOR_SCRIPT_DEBUGGER" })
            Environment.SetEnvironmentVariable(name, null);
        Harden();
        var window = new MainWindow();
        return window.Run();
    }

    /// Process mitigations that cost nothing for this app. Failures are ignored (older Windows).
    static void Harden()
    {
        try { SetDllDirectoryW(""); } catch (Exception) { }   // no DLLs from the current folder
        try
        {
            uint extensionPointDisable = 1;   // no AppInit DLLs, legacy hooks or Winsock LSPs
            SetProcessMitigationPolicy(6, ref extensionPointDisable, (UIntPtr)4);
            uint imageLoad = 0x1 | 0x2 | 0x4;   // no remote images, no low-label images, prefer System32
            SetProcessMitigationPolicy(10, ref imageLoad, (UIntPtr)4);
        }
        catch (Exception) { }
    }
}

/// Runs posted work on the window's thread (what await needs to come back to the UI thread).
sealed class UiSyncContext : SynchronizationContext
{
    readonly ConcurrentQueue<(SendOrPostCallback, object?)> _queue = new();
    readonly IntPtr _hwnd;
    public const uint WM_RUN = WM_APP + 1;
    public UiSyncContext(IntPtr hwnd) { _hwnd = hwnd; }
    public override void Post(SendOrPostCallback d, object? state)
    {
        _queue.Enqueue((d, state));
        PostMessageW(_hwnd, WM_RUN, IntPtr.Zero, IntPtr.Zero);
    }
    public override void Send(SendOrPostCallback d, object? state) => throw new NotSupportedException();
    public override SynchronizationContext CreateCopy() => this;
    public void RunPending()
    {
        while (_queue.TryDequeue(out var item)) item.Item1(item.Item2);
    }
}

sealed class MainWindow
{
    const string Scheme = "dicelab", Host = "app";
    const string StartUrl = "dicelab://app/index.html";
    const string MinRuntime = "120.0.0.0";
    const string AppName = "DiceLabs";
    // Fail closed: if any request ever got past the request filter, it would go to a dead local port.
    // WebRTC (which goes out over UDP, outside the proxy) is limited to the dead proxy too.
    const string BrowserArgs = "--proxy-server=http://127.0.0.1:9 --proxy-bypass-list=<-loopback> " +
                               "--force-webrtc-ip-handling-policy=disable_non_proxied_udp";

    const int CmdInstall = 101, CmdBuiltIn = 102, CmdExit = 103, CmdReload = 201, CmdAbout = 301;

    static readonly HashSet<string> ContextMenuKeep = new(StringComparer.Ordinal)
        { "cut", "copy", "paste", "pasteAndMatchStyle", "selectAll", "undo", "redo" };

    readonly WndProc _wndProc;   // kept alive for the window's lifetime
    IntPtr _hwnd, _accel;
    UiSyncContext? _sync;
    readonly ContentStore? _store;
    readonly string? _dataDir;
    CoreWebView2Environment? _env;
    CoreWebView2Controller? _controller;
    CoreWebView2? _web;
    bool _safeToLoad;
    int _crashReloads;
    DateTime _lastCrash = DateTime.MinValue;
    bool _inCommand;
    string? _message;

    public MainWindow()
    {
        _wndProc = WindowProc;
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (!string.IsNullOrEmpty(local))
        {
            _dataDir = Path.Combine(local, "DiceLab");
            var key = LabFiles.StrictBase64(UpdateKey.PublicKeyBase64);
            if (key is { Length: 32 }) _store = new ContentStore(_dataDir, key);
        }
    }

    static bool IsLabUri(string? uri, out string path) => LabFiles.IsLabUri(uri, out path);

    public int Run()
    {
        var instance = GetModuleHandleW(null);
        var icon = LoadIconW(instance, (IntPtr)32512);
        if (icon == IntPtr.Zero) icon = LoadIconW(IntPtr.Zero, (IntPtr)32512);
        var wc = new WNDCLASSEX
        {
            cbSize = (uint)Marshal.SizeOf<WNDCLASSEX>(),
            lpfnWndProc = Marshal.GetFunctionPointerForDelegate(_wndProc),
            hInstance = instance,
            hIcon = icon,
            hIconSm = icon,
            hCursor = LoadCursorW(IntPtr.Zero, (IntPtr)32512),
            hbrBackground = GetSysColorBrush(COLOR_WINDOW),
            lpszClassName = "DiceAutobetLabWindow"
        };
        if (RegisterClassExW(ref wc) == 0) return 1;

        var dpi = (int)GetDpiForSystem();
        if (dpi <= 0) dpi = 96;
        int w = 1280 * dpi / 96, h = 860 * dpi / 96;
        int x = CW_USEDEFAULT, y = CW_USEDEFAULT;
        if (SystemParametersInfoW(SPI_GETWORKAREA, 0, out var work, 0))
        {
            int ww = work.Right - work.Left, wh = work.Bottom - work.Top;
            w = Math.Min(w, ww * 95 / 100); h = Math.Min(h, wh * 95 / 100);
            x = work.Left + (ww - w) / 2; y = work.Top + (wh - h) / 2;
        }
        _hwnd = CreateWindowExW(0, wc.lpszClassName, AppName, WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
                                x, y, w, h, IntPtr.Zero, BuildMenu(), instance, IntPtr.Zero);
        if (_hwnd == IntPtr.Zero) return 1;
        _accel = CreateAcceleratorTableW(new[]
        {
            new ACCEL { fVirt = FVIRTKEY | FCONTROL, key = (ushort)'O', cmd = CmdInstall },
            new ACCEL { fVirt = FVIRTKEY | FCONTROL, key = (ushort)'R', cmd = CmdReload },
            new ACCEL { fVirt = FVIRTKEY, key = VK_F5, cmd = CmdReload },
        }, 3);

        _sync = new UiSyncContext(_hwnd);
        SynchronizationContext.SetSynchronizationContext(_sync);
        UpdateTitle();
        ShowWindow(_hwnd, SW_SHOW);
        UpdateWindow(_hwnd);
        _sync.Post(_ => _ = StartAsync(), null);

        while (GetMessageW(out var msg, IntPtr.Zero, 0, 0) > 0)
        {
            if (_accel != IntPtr.Zero && TranslateAcceleratorW(_hwnd, _accel, ref msg) != 0) continue;
            TranslateMessage(ref msg);
            DispatchMessageW(ref msg);
        }
        return 0;
    }

    IntPtr BuildMenu()
    {
        var bar = CreateMenu();
        var file = CreatePopupMenu();
        AppendMenuW(file, MF_STRING, (UIntPtr)CmdInstall, "&Install Lab Update...\tCtrl+O");
        AppendMenuW(file, MF_STRING, (UIntPtr)CmdBuiltIn, "Use &Built-in Lab");
        AppendMenuW(file, MF_SEPARATOR, UIntPtr.Zero, null);
        AppendMenuW(file, MF_STRING, (UIntPtr)CmdExit, "E&xit");
        AppendMenuW(bar, MF_POPUP, (UIntPtr)(ulong)file, "&File");
        var view = CreatePopupMenu();
        AppendMenuW(view, MF_STRING, (UIntPtr)CmdReload, "&Reload Lab (starts a fresh session)\tCtrl+R");
        AppendMenuW(bar, MF_POPUP, (UIntPtr)(ulong)view, "&View");
        var help = CreatePopupMenu();
        AppendMenuW(help, MF_STRING, (UIntPtr)CmdAbout, "&About DiceLabs");
        AppendMenuW(bar, MF_POPUP, (UIntPtr)(ulong)help, "&Help");
        return bar;
    }

    // ---- start-up: every safety step must pass before the Lab loads ----

    async Task StartAsync()
    {
        try { await StartCoreAsync(); }
        catch (Exception e)
        {
            _safeToLoad = false;
            ShowMessage("A safety check failed while starting (" + e.GetType().Name + "), so nothing was loaded.");
        }
    }

    async Task StartCoreAsync()
    {
        if (LabFiles.BuiltIn == null)
        {
            ShowMessage("The Lab's built-in files failed their integrity check, so nothing was loaded.\n\n" +
                        "Download the app again from the original zip.");
            return;
        }
        if (_store == null || _dataDir == null)
        {
            ShowMessage("A safety check failed (no private app folder), so nothing was loaded.");
            return;
        }
        string version;
        try { version = CoreWebView2Environment.GetAvailableBrowserVersionString(); }
        catch (Exception e) when (e is DllNotFoundException or BadImageFormatException or EntryPointNotFoundException)
        {
            ShowMessage("A part of this app (WebView2Loader) could not be loaded, so nothing was loaded.\n\n" +
                        "Download the app again, and make sure you picked the build for this PC (x64 or ARM).");
            return;
        }
        catch (Exception)
        {
            ShowMessage("This app needs the Microsoft Edge WebView2 Runtime, which is part of Windows 10 and 11 " +
                        "but is missing here.\n\nInstall the \"Evergreen\" WebView2 Runtime from Microsoft's " +
                        "WebView2 page, then open the app again.");
            return;
        }
        if (string.IsNullOrEmpty(version) || CoreWebView2Environment.CompareBrowserVersions(version, MinRuntime) < 0)
        {
            ShowMessage("The Microsoft Edge WebView2 Runtime on this PC is too old (" + version + "). " +
                        "Run Windows Update, then open the app again.");
            return;
        }
        try
        {
            var scheme = new CoreWebView2CustomSchemeRegistration(Scheme) { TreatAsSecure = true, HasAuthorityComponent = true };
            var options = new CoreWebView2EnvironmentOptions(BrowserArgs, null, null, false,
                new List<CoreWebView2CustomSchemeRegistration> { scheme })
            {
                AreBrowserExtensionsEnabled = false,
                EnableTrackingPrevention = true,
            };
            _env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(_dataDir, "WebView2"), options);
            var controllerOptions = _env.CreateCoreWebView2ControllerOptions();
            controllerOptions.IsInPrivateModeEnabled = true;
            controllerOptions.ProfileName = "DiceLab";
            _controller = await _env.CreateCoreWebView2ControllerAsync(_hwnd, controllerOptions);
            _controller.IsVisible = false;
            _controller.AllowExternalDrop = false;
            _web = _controller.CoreWebView2;
            Lockdown(_web);
            _controller.AcceleratorKeyPressed += OnAcceleratorKey;
            _controller.MoveFocusRequested += (_, e) => e.Handled = true;
            if (!_web.Settings.IsScriptEnabled || _web.Settings.AreDevToolsEnabled || _web.Settings.AreHostObjectsAllowed
                || _web.Settings.IsWebMessageEnabled || !_controller.CoreWebView2.Profile.IsInPrivateModeEnabled)
                throw new InvalidOperationException("settings did not take");
        }
        catch (Exception e)
        {
            try { _controller?.Close(); } catch (Exception) { }
            _controller = null; _web = null;
            ShowMessage("A safety check failed while starting the page (" + e.GetType().Name + "), so nothing was loaded.");
            return;
        }
        _safeToLoad = true;
        ResizeWebView();
        LoadFreshLab();
        if (_store.LaunchNotice != null) Inform("Lab update removed", _store.LaunchNotice);
    }

    void Lockdown(CoreWebView2 web)
    {
        var s = web.Settings;
        s.IsScriptEnabled = true;               // the Lab is JavaScript
        s.IsWebMessageEnabled = false;          // no page-to-Windows messages
        s.AreHostObjectsAllowed = false;        // no Windows objects in the page
        s.AreDevToolsEnabled = false;
        s.AreDefaultScriptDialogsEnabled = true;
        s.AreDefaultContextMenusEnabled = true; // trimmed to editing commands below
        s.IsStatusBarEnabled = false;
        s.IsBuiltInErrorPageEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false;   // no print, save, find, view source
        s.IsZoomControlEnabled = true;
        s.IsPinchZoomEnabled = true;
        s.IsSwipeNavigationEnabled = false;
        s.IsPasswordAutosaveEnabled = false;
        s.IsGeneralAutofillEnabled = false;
        s.IsReputationCheckingRequired = false;   // nothing remote to check; sends no addresses out

        // Only the Lab may load, in this window, as the page itself.
        web.NavigationStarting += (s, e) => { if (!IsLabUri(e.Uri, out _)) e.Cancel = true; };
        web.FrameNavigationStarting += (_, e) => e.Cancel = true;
        web.NewWindowRequested += (_, e) => e.Handled = true;            // no pop-ups, ever
        web.DownloadStarting += (_, e) => { e.Cancel = true; e.Handled = true; };
        web.LaunchingExternalUriScheme += (_, e) => e.Cancel = true;     // no mailto:, ms-settings: ...
        web.PermissionRequested += (_, e) => { e.State = CoreWebView2PermissionState.Deny; e.Handled = true; };
        web.BasicAuthenticationRequested += (_, e) => e.Cancel = true;
        web.ClientCertificateRequested += (_, e) => e.Cancel = true;
        web.ServerCertificateErrorDetected += (_, e) => e.Action = CoreWebView2ServerCertificateErrorAction.Cancel;
        web.ContextMenuRequested += (_, e) =>
        {
            var items = e.MenuItems;
            for (int i = items.Count - 1; i >= 0; i--)
                if (!ContextMenuKeep.Contains(items[i].Name)) items.RemoveAt(i);
            if (items.Count == 0) e.Handled = true;
        };
        web.ProcessFailed += OnProcessFailed;

        // Every request goes through ServeRequest first.
        web.WebResourceRequested += ServeRequest;
        try
        {
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
            web.AddWebResourceRequestedFilter("dicelab://*", CoreWebView2WebResourceContext.All, CoreWebView2WebResourceRequestSourceKinds.All);
        }
        catch (Exception)
        {
            web.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            web.AddWebResourceRequestedFilter("dicelab://*", CoreWebView2WebResourceContext.All);
        }
    }

    /// Answers dicelab://app/ files from memory; refuses everything else so it never reaches the network.
    void ServeRequest(object? sender, CoreWebView2WebResourceRequestedEventArgs e)
    {
        var env = _env!;
        try
        {
            var request = e.Request;
            if (IsLabUri(request.Uri, out var path) && request.Method == "GET"
                && _store?.Active is { } lab && lab.Files.TryGetValue(path, out var file))
            {
                var headers = "Content-Type: " + file.MimeType +
                              "\nContent-Security-Policy: " + WebAssets.ContentSecurityPolicy + "; frame-ancestors 'none'" +
                              "\nX-Content-Type-Options: nosniff\nReferrer-Policy: no-referrer\nCache-Control: no-store";
                e.Response = env.CreateWebResourceResponse(new MemoryStream(file.Data, writable: false), 200, "OK", headers);
                return;
            }
        }
        catch (Exception) { }
        e.Response = env.CreateWebResourceResponse(null, 403, "Blocked", "Cache-Control: no-store");
    }

    void OnProcessFailed(object? sender, CoreWebView2ProcessFailedEventArgs e)
    {
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
        {
            _safeToLoad = false;
            ShowMessage("The Lab stopped unexpectedly. Close the app and open it again.");
            return;
        }
        // "Unresponsive" only means a long-running script (for example a big simulation run):
        // leave the page alone so the session is kept. Reload only if the page process really ended.
        if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited)
        {
            if (DateTime.UtcNow - _lastCrash > TimeSpan.FromSeconds(60)) _crashReloads = 0;
            _lastCrash = DateTime.UtcNow;
            _crashReloads++;
            if (_crashReloads <= 3) Reload();
            else
            {
                var hint = _store?.Active?.FromUpdate == true
                    ? "\n\nIf this started after an update, choose File > Use Built-in Lab." : "";
                ShowMessage("The Lab stopped unexpectedly several times. Close the app and open it again." + hint);
            }
        }
    }

    void OnAcceleratorKey(object? sender, CoreWebView2AcceleratorKeyPressedEventArgs e)
    {
        if (e.KeyEventKind == CoreWebView2KeyEventKind.SystemKeyDown)
        {
            // Alt+F / Alt+V / Alt+H and F10 open the menu bar even while the page has the keyboard.
            int vk = (int)e.VirtualKey;
            if (vk == 0x79 || vk == 'F' || vk == 'V' || vk == 'H')
            {
                e.Handled = true;
                var letter = vk == 0x79 ? IntPtr.Zero : (IntPtr)char.ToLowerInvariant((char)vk);
                PostMessageW(_hwnd, WM_SYSCOMMAND, (IntPtr)SC_KEYMENU, letter);
            }
            return;
        }
        if (e.KeyEventKind != CoreWebView2KeyEventKind.KeyDown) return;
        bool ctrl = GetKeyState(VK_CONTROL) < 0, shift = GetKeyState(VK_SHIFT) < 0, alt = GetKeyState(VK_MENU) < 0;
        if (shift || alt) return;
        int cmd = e.VirtualKey == VK_F5 && !ctrl ? CmdReload
                : ctrl && e.VirtualKey == 'R' ? CmdReload
                : ctrl && e.VirtualKey == 'O' ? CmdInstall : 0;
        if (cmd == 0) return;
        e.Handled = true;
        _sync?.Post(_ => Command(cmd), null);
    }

    // ---- loading and switching Labs ----

    void LoadFreshLab()
    {
        if (!_safeToLoad || _web == null || _controller == null || _store?.Active == null) return;
        _crashReloads = 0;
        _message = null;
        InvalidateRect(_hwnd, IntPtr.Zero, true);
        _controller.IsVisible = true;
        _web.Navigate(StartUrl);
        _controller.MoveFocus(CoreWebView2MoveFocusReason.Programmatic);
    }

    void Reload()
    {
        if (!_safeToLoad || _message != null || _web == null) return;
        _web.Navigate(StartUrl);
    }

    void UpdateTitle()
    {
        var lab = _store?.Active;
        SetWindowTextW(_hwnd, lab == null ? AppName
            : lab.FromUpdate ? AppName + " \u00B7 Lab " + lab.LabVersion + " (update " + lab.Sequence + ")"
            : AppName + " \u00B7 Lab " + lab.LabVersion + " (built in)");
    }

    void Inform(string title, string text) => MessageBoxW(_hwnd, text, title, MB_OK | MB_ICONINFORMATION);

    bool Confirm(string title, string text) =>
        MessageBoxW(_hwnd, text + "\n\nChoose OK to continue.", title, MB_OKCANCEL | MB_ICONQUESTION | MB_DEFBUTTON2) == IDOK;

    void ShowMessage(string text)
    {
        _message = text;
        if (_controller != null) { try { _controller.IsVisible = false; } catch (Exception) { } }
        InvalidateRect(_hwnd, IntPtr.Zero, true);
    }

    void ChooseUpdate()
    {
        if (!_safeToLoad || _store == null)
        {
            Inform("Can't install an update now", "The app's safety checks did not all pass, so updates are turned off.");
            return;
        }
        var path = PickUpdateFile();
        if (path != null) InstallUpdate(path);
    }

    string? PickUpdateFile()
    {
        const int max = 32768;
        var filter = Marshal.StringToHGlobalUni("DiceLabs update (*.dicelab)\0*.dicelab\0\0");
        var title = Marshal.StringToHGlobalUni("Choose a DiceLabs update file (.dicelab)");
        var ext = Marshal.StringToHGlobalUni("dicelab");
        var buffer = Marshal.AllocHGlobal(max * 2);
        try
        {
            Marshal.WriteInt16(buffer, 0);
            var ofn = new OPENFILENAME
            {
                lStructSize = Marshal.SizeOf<OPENFILENAME>(),
                hwndOwner = _hwnd,
                lpstrFilter = filter,
                nFilterIndex = 1,
                lpstrFile = buffer,
                nMaxFile = max,
                lpstrTitle = title,
                lpstrDefExt = ext,
                Flags = OFN_EXPLORER | OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_HIDEREADONLY
                        | OFN_NOCHANGEDIR | OFN_DONTADDTORECENT
            };
            return GetOpenFileNameW(ref ofn) ? Marshal.PtrToStringUni(buffer) : null;
        }
        finally
        {
            Marshal.FreeHGlobal(filter); Marshal.FreeHGlobal(title); Marshal.FreeHGlobal(ext); Marshal.FreeHGlobal(buffer);
        }
    }

    void InstallUpdate(string path)
    {
        var store = _store!;
        byte[] fileData;
        try
        {
            var info = new FileInfo(path);
            if (!info.Exists || (info.Attributes & FileAttributes.Directory) != 0 || info.Length > UpdateVerifier.MaxFileBytes)
            {
                Inform("Update refused", "That file is not a Lab update.");
                return;
            }
            fileData = File.ReadAllBytes(path);
        }
        catch (Exception)
        {
            Inform("Update refused", "The file could not be read.");
            return;
        }
        var key = LabFiles.StrictBase64(UpdateKey.PublicKeyBase64)!;
        LabContent update;
        try { update = UpdateVerifier.Verify(fileData, key); }
        catch (UpdateRefused refused) { Inform("Update refused", refused.Message + " Nothing was changed."); return; }
        catch (Exception) { Inform("Update refused", "The file could not be checked. Nothing was changed."); return; }

        var minimum = store.MinimumAllowed;
        if (update.Sequence < minimum)
        {
            Inform("Update not needed",
                   "This is update " + update.Sequence + ". The Lab in use is at " + (store.Active?.Sequence ?? 0) +
                   ", and the newest update installed so far is " + store.HighestInstalled +
                   ". Older or repeated updates are not installed.");
            return;
        }
        var made = update.Created.Length == 0 ? "" : ", made " + update.Created;
        if (!Confirm("Install Lab update " + update.Sequence + "?",
                     "The signature checked out. Lab version " + update.LabVersion + made + ".\n\n" +
                     "The Lab reloads, so the current session is cleared.")) return;
        try { store.Install(update, fileData); }
        catch (Exception)
        {
            Inform("Update not installed", "The update could not be saved, so nothing was changed.");
            return;
        }
        UpdateTitle();
        LoadFreshLab();
    }

    void UseBuiltInLab()
    {
        var builtIn = LabFiles.BuiltIn;
        if (builtIn == null || _store == null) return;
        if (_store.Active?.FromUpdate != true)
        {
            Inform("Already using the built-in Lab", "Lab version " + builtIn.LabVersion + " is in use.");
            return;
        }
        if (!Confirm("Go back to the built-in Lab?",
                     "The installed update is removed and Lab version " + builtIn.LabVersion + " loads. " +
                     "The current session is cleared. You can install the update again later.")) return;
        try { _store.RevertToBuiltIn(); }
        catch (Exception) { Inform("Nothing changed", "The installed update could not be removed."); return; }
        UpdateTitle();
        LoadFreshLab();
    }

    void About()
    {
        var lab = _store?.Active;
        var which = lab == null ? "none loaded"
            : lab.FromUpdate ? lab.LabVersion + " (update " + lab.Sequence + ")" : lab.LabVersion + " (built in)";
        Inform("About " + AppName,
               AppName + " for Windows\nLab version: " + which +
               "\n\nRuns offline. Lab updates are installed only from signed .dicelab files.");
    }

    void Command(int id)
    {
        if (_inCommand) return;   // one dialog at a time (keys can arrive while a dialog is open)
        _inCommand = true;
        try { RunCommand(id); }
        finally { _inCommand = false; }
    }

    void RunCommand(int id)
    {
        switch (id)
        {
            case CmdInstall: ChooseUpdate(); break;
            case CmdBuiltIn: UseBuiltInLab(); break;
            case CmdExit: DestroyWindow(_hwnd); break;
            case CmdReload: Reload(); break;
            case CmdAbout: About(); break;
        }
    }

    void ResizeWebView()
    {
        if (_controller == null) return;
        GetClientRect(_hwnd, out var r);
        try { _controller.Bounds = new System.Drawing.Rectangle(0, 0, r.Right - r.Left, r.Bottom - r.Top); }
        catch (Exception) { }
    }

    void PaintMessage()
    {
        var ps = new PAINTSTRUCT();
        var hdc = BeginPaint(_hwnd, out ps);
        GetClientRect(_hwnd, out var client);
        FillRect(hdc, ref client, GetSysColorBrush(COLOR_WINDOW));
        if (_message != null)
        {
            var dpi = (int)GetDpiForWindow(_hwnd);
            if (dpi <= 0) dpi = 96;
            var font = CreateFontW(-(11 * dpi / 72), 0, 0, 0, 400, 0, 0, 0, 1, 0, 0, 5, 0, "Segoe UI");
            var old = SelectObject(hdc, font);
            SetBkMode(hdc, 1);
            SetTextColor(hdc, GetSysColor(COLOR_WINDOWTEXT));
            int width = Math.Min(client.Right - client.Left - 40 * dpi / 96, 560 * dpi / 96);
            var box = new RECT { Left = 0, Top = 0, Right = Math.Max(width, 100), Bottom = 0 };
            DrawTextW(hdc, _message, -1, ref box, DT_CENTER | DT_WORDBREAK | DT_NOPREFIX | DT_CALCRECT);
            int bw = box.Right - box.Left, bh = box.Bottom - box.Top;
            box.Left = (client.Right - bw) / 2; box.Right = box.Left + bw;
            box.Top = Math.Max(0, (client.Bottom - bh) / 2); box.Bottom = box.Top + bh;
            DrawTextW(hdc, _message, -1, ref box, DT_CENTER | DT_WORDBREAK | DT_NOPREFIX);
            SelectObject(hdc, old);
            DeleteObject(font);
        }
        EndPaint(_hwnd, ref ps);
    }

    IntPtr WindowProc(IntPtr hwnd, uint msg, IntPtr wParam, IntPtr lParam)
    {
        try
        {
            switch (msg)
            {
                case UiSyncContext.WM_RUN:
                    _sync?.RunPending();
                    return IntPtr.Zero;
                case WM_COMMAND:
                    Command(LoWord(wParam));
                    return IntPtr.Zero;
                case WM_SIZE:
                    if (_controller != null)
                    {
                        // Hidden while minimized (as WebView2 recommends); shown again on restore.
                        bool minimized = (long)wParam == 1;
                        try { _controller.IsVisible = !minimized && _message == null && _safeToLoad; } catch (Exception) { }
                    }
                    ResizeWebView();
                    InvalidateRect(hwnd, IntPtr.Zero, true);
                    return IntPtr.Zero;
                case WM_MOVE:
                case WM_MOVING:
                    try { _controller?.NotifyParentWindowPositionChanged(); } catch (Exception) { }
                    break;
                case WM_SETFOCUS:
                    if (_message == null)
                        _sync?.Post(_ => { try { _controller?.MoveFocus(CoreWebView2MoveFocusReason.Programmatic); } catch (Exception) { } }, null);
                    break;
                case WM_PAINT:
                    PaintMessage();
                    return IntPtr.Zero;
                case WM_ERASEBKGND:
                    return (IntPtr)1;
                case WM_GETMINMAXINFO:
                {
                    var info = Marshal.PtrToStructure<MINMAXINFO>(lParam);
                    var dpi = hwnd == IntPtr.Zero ? 96 : (int)GetDpiForWindow(hwnd);
                    if (dpi <= 0) dpi = 96;
                    info.ptMinTrackSize.X = 720 * dpi / 96;
                    info.ptMinTrackSize.Y = 520 * dpi / 96;
                    Marshal.StructureToPtr(info, lParam, false);
                    return IntPtr.Zero;
                }
                case WM_DPICHANGED:
                {
                    var r = Marshal.PtrToStructure<RECT>(lParam);
                    SetWindowPos(hwnd, IntPtr.Zero, r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top, SWP_NOZORDER | SWP_NOACTIVATE);
                    return IntPtr.Zero;
                }
                case WM_CLOSE:
                    DestroyWindow(hwnd);
                    return IntPtr.Zero;
                case WM_DESTROY:
                    try { _controller?.Close(); } catch (Exception) { }
                    _controller = null; _web = null; _safeToLoad = false;
                    PostQuitMessage(0);
                    return IntPtr.Zero;
            }
        }
        catch (Exception e)
        {
            // Never let an error escape into Windows' message loop; show it and keep the app in a safe state.
            _safeToLoad = _safeToLoad && _web != null;
            try { MessageBoxW(hwnd, "Something went wrong: " + e.Message, AppName, MB_OK | MB_ICONWARNING); } catch (Exception) { }
            return IntPtr.Zero;
        }
        return DefWindowProcW(hwnd, msg, wParam, lParam);
    }
}
