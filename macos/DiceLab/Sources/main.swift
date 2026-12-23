// DiceLabs for macOS: a locked-down native window around the Lab.
//
// Security design (defence in depth):
//  1. App Sandbox ON. Its only other permission is outgoing connections, which
//     Apple's web view needs just to start its page process inside the sandbox
//     (without it the page process crashes at launch). No files outside the app's
//     container (except reading the one update file you pick in File > Install
//     Lab Update), no camera/mic/contacts, no incoming connections.
//     To keep the page offline anyway: a WebKit content blocker refuses every
//     http, https, ws, wss and ftp load (layer 4b), on top of the CSP and the
//     navigation lock. The native code itself opens no connections.
//  2. The Lab's three files are compiled INTO this binary (WebAssets.swift) and
//     served from memory by a private "dicelab://app/" URL scheme. Nothing is
//     read from disk or the internet at run time. Each file's SHA-256 is checked
//     at launch; on any mismatch the app shows an error and loads nothing.
//  3. A strict Content-Security-Policy is sent as a header AND a <meta> tag:
//     scripts only from the bundled files, no network (connect-src 'none'),
//     no frames, no plugins, no forms.
//  4. Navigation is locked to dicelab://app/: every other URL is refused, new
//     windows/popups are refused, and there is NO bridge from page JavaScript
//     to native code (no WKScriptMessageHandler).
//  4b. Content blocker: all http(s)/ws(s)/ftp requests are blocked by WebKit
//     itself; if the blocker can't be installed, nothing is loaded.
//  5. Non-persistent website data store: no cookies, storage or cache on disk.
//  6. Hardened runtime + code signature (see build.sh).
//  7. Signed Lab updates (File > Install Lab Update…): a .dicelab file is used
//     only if its Ed25519 signature checks out against the public key compiled
//     into this app (UpdateKey.swift), it names this app, it holds exactly the
//     three Lab files with matching SHA-256, and its update number is higher than
//     the Lab in use and not below the newest update ever installed (no going
//     back to older updates, even after File > Use Built-in Lab). An update replaces only
//     the page files: the sandbox, CSP header, content blocker and navigation
//     lock above stay fixed in the app. The sandbox lets the app read only the
//     file you pick. The accepted file is kept in the app's own container and
//     checked again at every launch; if it fails, the built-in Lab is used.

import Cocoa
import CryptoKit
import UniformTypeIdentifiers
import WebKit

let labScheme = "dicelab"
let labHost = "app"
let startURL = URL(string: "\(labScheme)://\(labHost)/index.html")!

func isLabURL(_ url: URL?) -> Bool {
    guard let url = url else { return false }
    return url.scheme?.lowercased() == labScheme && url.host?.lowercased() == labHost
        && url.user == nil && url.password == nil && url.port == nil
}

// MARK: - Lab content: built-in files, or a verified signed update

struct LoadedFile { let mimeType: String; let data: Data }

struct LabContent {
    let files: [String: LoadedFile]
    let sequence: Int
    let labVersion: String
    let created: String        // display only, "" for the built-in Lab
    let fromUpdate: Bool
}

func sha256Hex(_ data: Data) -> String {
    SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
}

/// The Lab compiled into this binary. nil if any file failed its integrity check (fail closed).
let builtInLab: LabContent? = {
    var out: [String: LoadedFile] = [:]
    for (path, asset) in WebAssets.files {
        guard let data = Data(base64Encoded: asset.base64), sha256Hex(data) == asset.sha256 else { return nil }
        out[path] = LoadedFile(mimeType: asset.mimeType, data: data)
    }
    return out.isEmpty ? nil : LabContent(files: out, sequence: WebAssets.sequence,
                                          labVersion: WebAssets.labVersion, created: "", fromUpdate: false)
}()

struct UpdateRefused: Error { let reason: String }

enum UpdateVerifier {
    static let maxFileBytes = 5_000_000
    static let appID = "local.dicelab.lab"

    private static func matches(_ s: String, _ pattern: String) -> Bool {
        s.range(of: pattern, options: .regularExpression) != nil
    }

    /// A JSON whole number only (not true/false, not 1.5).
    private static func exactInt(_ value: Any?) -> Int? {
        guard let n = value as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID(),
              n.doubleValue == Double(n.intValue) else { return nil }
        return n.intValue
    }

    /// Checks a .dicelab file completely. Throws UpdateRefused unless every check passes.
    static func verify(_ fileData: Data) throws -> LabContent {
        guard fileData.count <= maxFileBytes else { throw UpdateRefused(reason: "The file is too large to be a Lab update.") }
        guard let outer = (try? JSONSerialization.jsonObject(with: fileData)) as? [String: Any],
              exactInt(outer["format"]) == 1,
              let payloadB64 = outer["payload"] as? String, let payload = Data(base64Encoded: payloadB64),
              let sigB64 = outer["signature"] as? String, let signature = Data(base64Encoded: sigB64),
              signature.count == 64 else {
            throw UpdateRefused(reason: "The file is not a Lab update.")
        }
        guard let keyData = Data(base64Encoded: UpdateKey.publicKeyBase64),
              let key = try? Curve25519.Signing.PublicKey(rawRepresentation: keyData) else {
            throw UpdateRefused(reason: "The app's update key is unreadable.")
        }
        // Nothing inside the payload is trusted until this passes.
        guard key.isValidSignature(signature, for: payload) else {
            throw UpdateRefused(reason: "The signature does not match. The file was changed or was not made for this app.")
        }
        guard let p = (try? JSONSerialization.jsonObject(with: payload)) as? [String: Any],
              exactInt(p["format"]) == 1,
              p["app"] as? String == appID,
              let seq = exactInt(p["sequence"]), seq > 0, seq < 1_000_000_000,
              let version = p["labVersion"] as? String, matches(version, "^[A-Za-z0-9_.-]{1,64}\\z"),
              let files = p["files"] as? [String: Any] else {
            throw UpdateRefused(reason: "The update's contents are not in the expected form.")
        }
        // Exactly the Lab's own files; content types come from the app, never the file.
        guard Set(files.keys) == Set(WebAssets.files.keys) else {
            throw UpdateRefused(reason: "The update holds unexpected files.")
        }
        var out: [String: LoadedFile] = [:]
        for (path, value) in files {
            guard let entry = value as? [String: Any],
                  let hash = entry["sha256"] as? String, matches(hash, "^[0-9a-f]{64}\\z"),
                  let b64 = entry["base64"] as? String, let data = Data(base64Encoded: b64),
                  sha256Hex(data) == hash,
                  let mime = WebAssets.files[path]?.mimeType else {
                throw UpdateRefused(reason: "A file inside the update failed its integrity check.")
            }
            out[path] = LoadedFile(mimeType: mime, data: data)
        }
        var created = ""
        if let c = p["created"] as? String, c.count >= 10 {
            let day = String(c.prefix(10))
            if matches(day, "^[0-9]{4}-[0-9]{2}-[0-9]{2}\\z") { created = day }
        }
        return LabContent(files: out, sequence: seq, labVersion: version, created: created, fromUpdate: true)
    }
}

/// Which Lab is in use. Used only on the main thread.
final class ContentStore {
    private(set) var active: LabContent? = builtInLab
    private(set) var launchNotice: String?

    /// Highest update number ever installed (kept in the app's own preferences).
    /// Updates below it are refused, even after going back to the built-in Lab.
    private static let highestKey = "HighestInstalledUpdate"
    var highestInstalled: Int { UserDefaults.standard.integer(forKey: Self.highestKey) }

    /// The lowest update number that may be installed now.
    var minimumAllowed: Int { max((active?.sequence ?? Int.max - 1) + 1, highestInstalled) }

    /// Application Support/DiceLab inside the app's sandbox container.
    static var savedUpdateURL: URL? {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?
            .appendingPathComponent("DiceLab", isDirectory: true)
            .appendingPathComponent("installed-update.dicelab")
    }

    init() {
        guard let builtIn = builtInLab, let url = Self.savedUpdateURL,
              FileManager.default.fileExists(atPath: url.path) else { return }
        do {
            let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? Int.max
            guard size <= UpdateVerifier.maxFileBytes else { throw UpdateRefused(reason: "too large") }
            let update = try UpdateVerifier.verify(try Data(contentsOf: url))
            if update.sequence > builtIn.sequence && update.sequence >= highestInstalled {
                active = update
            } else {
                try? FileManager.default.removeItem(at: url)   // built-in is newer, or an older update
            }
        } catch {
            try? FileManager.default.removeItem(at: url)
            launchNotice = "The installed Lab update failed its check at launch, so it was removed and the built-in Lab is in use."
        }
    }

    /// Saves the exact verified bytes, then switches to them. Throws if saving fails (nothing changes).
    func install(_ content: LabContent, fileData: Data) throws {
        guard let url = Self.savedUpdateURL else { throw UpdateRefused(reason: "No place to save the update.") }
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try fileData.write(to: url, options: .atomic)
        active = content
        if content.sequence > highestInstalled {
            UserDefaults.standard.set(content.sequence, forKey: Self.highestKey)
        }
    }

    func revertToBuiltIn() throws {
        if let url = Self.savedUpdateURL, FileManager.default.fileExists(atPath: url.path) {
            try FileManager.default.removeItem(at: url)
        }
        active = builtInLab
    }
}

// MARK: - dicelab:// scheme: serves only the bundled files

final class LabSchemeHandler: NSObject, WKURLSchemeHandler {
    let store: ContentStore
    init(store: ContentStore) { self.store = store }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        let requestURL = urlSchemeTask.request.url
        guard isLabURL(requestURL), let url = requestURL,
              urlSchemeTask.request.httpMethod == nil || urlSchemeTask.request.httpMethod == "GET",
              let file = store.active?.files[url.path] else {
            urlSchemeTask.didFailWithError(NSError(domain: NSURLErrorDomain,
                                                   code: NSURLErrorFileDoesNotExist))
            return
        }
        let headers = [
            "Content-Type": file.mimeType,
            "Content-Length": String(file.data.count),
            "Content-Security-Policy": WebAssets.contentSecurityPolicy + "; frame-ancestors 'none'",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Cache-Control": "no-store"
        ]
        guard let response = HTTPURLResponse(url: url, statusCode: 200,
                                             httpVersion: "HTTP/1.1", headerFields: headers) else {
            urlSchemeTask.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorUnknown))
            return
        }
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(file.data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Responses are sent synchronously in start(), so there is nothing to cancel.
    }
}

// MARK: - Window and web view

let networkBlockRules = """
[{"trigger":{"url-filter":"^https?://"},"action":{"type":"block"}},
 {"trigger":{"url-filter":"^wss?://"},"action":{"type":"block"}},
 {"trigger":{"url-filter":"^ftp://"},"action":{"type":"block"}}]
"""

final class LabWindowController: NSObject, WKNavigationDelegate, WKUIDelegate, NSWindowDelegate {
    let window: NSWindow
    private var networkBlockActive = false
    let webView: WKWebView
    let store: ContentStore
    private let schemeHandler: LabSchemeHandler
    private var crashReloads = 0

    override init() {
        let contentStore = ContentStore()
        store = contentStore
        schemeHandler = LabSchemeHandler(store: contentStore)
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(schemeHandler, forURLScheme: labScheme)
        config.websiteDataStore = WKWebsiteDataStore.nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.preferences.isFraudulentWebsiteWarningEnabled = false   // nothing remote to check
        config.defaultWebpagePreferences.allowsContentJavaScript = true   // the Lab is JavaScript
        config.mediaTypesRequiringUserActionForPlayback = .all
        config.userContentController = WKUserContentController()           // empty: no native bridge

        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 860), configuration: config)
        webView.allowsBackForwardNavigationGestures = false
        webView.allowsLinkPreview = false
        webView.allowsMagnification = true
        webView.autoresizingMask = [.width, .height]

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1280, height: 860),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "DiceLabs"
        window.minSize = NSSize(width: 720, height: 520)
        window.contentView = webView
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("DiceLabMainWindow")

        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        window.delegate = self
    }

    /// True only if WebKit will call our navigation-policy methods (guards against an API mismatch).
    private var navigationLockWired: Bool {
        responds(to: Selector(("webView:decidePolicyForNavigationAction:decisionHandler:")))
            && responds(to: Selector(("webView:decidePolicyForNavigationResponse:decisionHandler:")))
    }

    func show() {
        window.makeKeyAndOrderFront(nil)
        if builtInLab == nil {
            showMessage("The Lab's built-in files failed their integrity check, so nothing was loaded.\n\n" +
                        "Rebuild the app from the original download (build.sh checks every file first).")
        } else if !navigationLockWired {
            showMessage("A safety check failed (navigation lock not active), so nothing was loaded.")
        } else {
            installNetworkBlockThenLoad()
        }
        updateTitle()
        if let notice = store.launchNotice {
            DispatchQueue.main.async { [weak self] in self?.inform("Lab update removed", notice) }
        }
    }

    private func installNetworkBlockThenLoad() {
        guard let ruleStore = WKContentRuleListStore.default() else {
            showMessage("A safety check failed (network block unavailable), so nothing was loaded.")
            return
        }
        ruleStore.compileContentRuleList(forIdentifier: "DiceLabNetworkBlock",
                                     encodedContentRuleList: networkBlockRules) { [weak self] list, _ in
            guard let self = self else { return }
            guard let list = list else {
                self.showMessage("A safety check failed (network block could not be installed), so nothing was loaded.")
                return
            }
            self.webView.configuration.userContentController.add(list)
            self.networkBlockActive = true
            self.webView.load(URLRequest(url: startURL))
        }
    }

    private var safeToLoad: Bool { store.active != nil && navigationLockWired && networkBlockActive }

    func reload() {
        guard safeToLoad, window.contentView === webView else { return }
        webView.load(URLRequest(url: startURL))
    }

    /// After switching Labs: put the web view back (it may be showing an error) and load fresh.
    private func loadFreshLab() {
        guard safeToLoad else { return }
        crashReloads = 0
        window.contentView = webView
        webView.load(URLRequest(url: startURL))
    }

    private func updateTitle() {
        guard let lab = store.active else { window.title = "DiceLabs"; return }
        window.title = lab.fromUpdate
            ? "DiceLabs \u{00B7} Lab \(lab.labVersion) (update \(lab.sequence))"
            : "DiceLabs \u{00B7} Lab \(lab.labVersion) (built in)"
    }

    private func inform(_ title: String, _ text: String) {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = text
        alert.runModal()
    }

    private func confirm(_ title: String, _ text: String, _ button: String) -> Bool {
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = text
        alert.addButton(withTitle: button)
        alert.addButton(withTitle: "Cancel")
        return alert.runModal() == .alertFirstButtonReturn
    }

    // MARK: Signed updates

    func chooseUpdate() {
        guard safeToLoad else {
            inform("Can't install an update now", "The app's safety checks did not all pass, so updates are turned off.")
            return
        }
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.resolvesAliases = true
        if let type = UTType(filenameExtension: "dicelab") { panel.allowedContentTypes = [type] }
        panel.message = "Choose a DiceLabs update file (.dicelab)"
        panel.prompt = "Check Update"
        guard panel.runModal() == .OK, let url = panel.url else { return }
        installUpdate(from: url)
    }

    private func installUpdate(from url: URL) {
        let fileData: Data
        do {
            let values = try url.resourceValues(forKeys: [.isRegularFileKey, .fileSizeKey])
            guard values.isRegularFile == true, let size = values.fileSize,
                  size <= UpdateVerifier.maxFileBytes else {
                inform("Update refused", "That file is not a Lab update.")
                return
            }
            fileData = try Data(contentsOf: url)
        } catch {
            inform("Update refused", "The file could not be read.")
            return
        }
        let update: LabContent
        do {
            update = try UpdateVerifier.verify(fileData)
        } catch let refused as UpdateRefused {
            inform("Update refused", refused.reason + " Nothing was changed.")
            return
        } catch {
            inform("Update refused", "The file could not be checked. Nothing was changed.")
            return
        }
        let minimum = store.minimumAllowed
        guard update.sequence >= minimum else {
            let inUse = store.active?.sequence ?? 0
            inform("Update not needed",
                   "This is update \(update.sequence). The Lab in use is at \(inUse), and the newest " +
                   "update installed so far is \(store.highestInstalled). Older or repeated updates are not installed.")
            return
        }
        let made = update.created.isEmpty ? "" : ", made \(update.created)"
        guard confirm("Install Lab update \(update.sequence)?",
                      "The signature checked out. Lab version \(update.labVersion)\(made).\n\n" +
                      "The Lab reloads, so the current session is cleared.", "Install") else { return }
        do {
            try store.install(update, fileData: fileData)
        } catch {
            inform("Update not installed", "The update could not be saved, so nothing was changed.")
            return
        }
        updateTitle()
        loadFreshLab()
    }

    func useBuiltInLab() {
        guard let builtIn = builtInLab else { return }
        guard store.active?.fromUpdate == true else {
            inform("Already using the built-in Lab", "Lab version \(builtIn.labVersion) is in use.")
            return
        }
        guard confirm("Go back to the built-in Lab?",
                      "The installed update is removed and Lab version \(builtIn.labVersion) loads. " +
                      "The current session is cleared. You can install the update again later.",
                      "Use Built-in Lab") else { return }
        do {
            try store.revertToBuiltIn()
        } catch {
            inform("Nothing changed", "The installed update could not be removed.")
            return
        }
        updateTitle()
        loadFreshLab()
    }

    private func showMessage(_ text: String) {
        let label = NSTextField(wrappingLabelWithString: text)
        label.alignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        let view = NSView()
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.widthAnchor.constraint(lessThanOrEqualToConstant: 560)
        ])
        window.contentView = view
    }

    // Only dicelab://app/ may load, in the main window, and only as the page itself.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(isLabURL(navigationAction.request.url) ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(isLabURL(navigationResponse.response.url) ? .allow : .cancel)
    }

    // A page that loaded fully resets the crash counter.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        crashReloads = 0
    }

    // No popups or new windows, ever.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        return nil
    }

    // If the page's content process ever crashes, start clean rather than leave a blank window.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        crashReloads += 1
        if crashReloads <= 3 { reload() }
        else {
            let hint = store.active?.fromUpdate == true
                ? "\n\nIf this started after an update, choose File > Use Built-in Lab." : ""
            showMessage("The Lab stopped unexpectedly several times. Quit and open the app again." + hint)
        }
    }
}

// MARK: - App

final class AppDelegate: NSObject, NSApplicationDelegate {
    var controller: LabWindowController?

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = buildMenu()
        let c = LabWindowController()
        controller = c
        c.show()
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    @objc func reloadLab(_ sender: Any?) { controller?.reload() }
    @objc func installLabUpdate(_ sender: Any?) { controller?.chooseUpdate() }
    @objc func useBuiltInLab(_ sender: Any?) { controller?.useBuiltInLab() }

    private func buildMenu() -> NSMenu {
        let main = NSMenu()

        let appItem = NSMenuItem(); main.addItem(appItem)
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About DiceLabs",
                        action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide DiceLabs", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others",
                                         action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit DiceLabs", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu

        let fileItem = NSMenuItem(); main.addItem(fileItem)
        let file = NSMenu(title: "File")
        file.addItem(withTitle: "Install Lab Update\u{2026}",
                     action: #selector(AppDelegate.installLabUpdate(_:)), keyEquivalent: "o").target = self
        file.addItem(withTitle: "Use Built-in Lab",
                     action: #selector(AppDelegate.useBuiltInLab(_:)), keyEquivalent: "").target = self
        file.addItem(.separator())
        file.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileItem.submenu = file

        // Edit menu: needed for Copy/Paste/Select All in the Lab's text fields.
        let editItem = NSMenuItem(); main.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = edit

        let viewItem = NSMenuItem(); main.addItem(viewItem)
        let view = NSMenu(title: "View")
        let reloadItem = view.addItem(withTitle: "Reload Lab (starts a fresh session)",
                                      action: #selector(AppDelegate.reloadLab(_:)), keyEquivalent: "r")
        reloadItem.target = self
        view.addItem(.separator())
        view.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = view

        let windowItem = NSMenuItem(); main.addItem(windowItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowItem.submenu = windowMenu
        NSApp.windowsMenu = windowMenu

        return main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
