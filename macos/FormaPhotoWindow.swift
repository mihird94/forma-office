import Cocoa
import ImageIO
import UniformTypeIdentifiers
import WebKit

private let editorURL = URL(string: "forma-photo://editor/photo/index.html")!

/// This origin serves only the packaged editor. It has no file-system or Office host bridge.
final class PhotoAssets: NSObject, WKURLSchemeHandler {
    let snapshot: FormaWebAssetSnapshot
    init(root: URL) { snapshot = FormaWebAssetSnapshot(root: root) }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "editor",
              let data = snapshot.data(for: String(url.path.dropFirst())) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        let mime = url.pathExtension == "js" ? "text/javascript" :
            UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                        headerFields: ["Content-Type": mime])!)
        task.didReceive(data)
        task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor
final class PhotoWindow: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply, NSWindowDelegate {
    let window: NSWindow
    let web: WKWebView
    let source: URL?
    private var projectURL: URL?
    private var projectRevision: FormaRevision?
    private let pasteboard: NSPasteboard
    private let nativeEngine = PhotoNativeStore()
    private var folderRoot: URL?
    private var folderFiles: [String: URL] = [:]
    var onClose: (() -> Void)?
    var onOpen: (() -> Void)?
    private var closing = false

    nonisolated private static let supportedFolderExtensions: Set<String> = [
        "jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff", "heic", "heif", "psd", "fphoto", "json",
        "dng", "cr2", "cr3", "nef", "nrw", "arw", "raf", "rw2", "orf", "pef", "srw", "iiq", "3fr", "dcr",
        "erf", "mos", "mrw", "raw", "rwl", "sr2", "x3f",
    ]

    init(source: URL?, assets: PhotoAssets, pasteboard: NSPasteboard = .general) {
        self.pasteboard = pasteboard
        self.source = source
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(assets, forURLScheme: "forma-photo")
        web = WKWebView(frame: .zero, configuration: config)
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1220, height: 800),
                          styleMask: [.titled, .closable, .resizable, .miniaturizable], backing: .buffered, defer: false)
        super.init()
        config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "photo")
        window.isReleasedWhenClosed = false
        window.title = source.map { $0.lastPathComponent + " — Forma Photo" } ?? "Forma Photo"
        window.minSize = NSSize(width: 760, height: 480)
        window.contentView = web
        window.center()
        window.delegate = self
        web.navigationDelegate = self
        web.uiDelegate = self
        web.load(URLRequest(url: editorURL))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.request.url == editorURL && action.targetFrame?.isMainFrame == true ? .allow : .cancel)
    }

    private func importSource() {
        guard let source else { return }
        let revision = FormaRevision(source)
        Task {
            do {
                let data = try await Task.detached { try Data(contentsOf: source, options: .mappedIfSafe) }.value
                let mime = UTType(filenameExtension: source.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
                _ = try await web.callAsyncJavaScript("await window.formaPhoto.openBytes(name, mime, data); return true",
                    arguments: ["name": source.lastPathComponent, "mime": mime, "data": data.base64EncodedString()],
                    in: nil, contentWorld: .page)
                if source.pathExtension.lowercased() == "fphoto" {
                    projectURL = source
                    projectRevision = revision
                }
            } catch { show(error) }
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url == editorURL,
              let body = message.body as? [String: String] else { replyHandler(nil, "Invalid editor command."); return }
        if body["action"] == "resetProject" {
            projectURL = nil
            projectRevision = nil
            replyHandler(true, nil)
            return
        }
        if body["action"] == "ready" { importSource(); replyHandler(true, nil); return }
        if body["action"] == "open" { onOpen?(); replyHandler(true, nil); return }
        if tryFolderCommand(body, replyHandler: replyHandler) { return }
        if tryNativeCommand(body, replyHandler: replyHandler) { return }
        guard let encoded = body["data"], let bytes = Data(base64Encoded: encoded) else {
            replyHandler(nil, "Invalid file contents."); return
        }
        if body["action"] == "copy" {
            let board = pasteboard
            board.clearContents()
            if board.setData(bytes, forType: .png) { replyHandler(true, nil) }
            else { replyHandler(nil, "Could not copy PNG.") }
            return
        }
        guard body["action"] == "save", let name = body["name"] else { replyHandler(nil, "Unknown command."); return }
        save(bytes, named: name, replyHandler: replyHandler)
    }

    private func tryFolderCommand(_ body: [String: String], replyHandler: @escaping (Any?, String?) -> Void) -> Bool {
        guard let action = body["action"],
              ["folder-pick", "folder-thumb", "folder-read", "folder-save-cull"].contains(action) else { return false }
        switch action {
        case "folder-pick":
            let panel = NSOpenPanel()
            panel.canChooseDirectories = true
            panel.canChooseFiles = false
            panel.allowsMultipleSelection = false
            panel.prompt = "Open Photo Folder"
            panel.beginSheetModal(for: window) { result in
                guard result == .OK, let root = panel.url else { replyHandler(nil, nil); return }
                Task.detached {
                    do {
                        let urls = try FileManager.default.contentsOfDirectory(
                            at: root,
                            includingPropertiesForKeys: [.isRegularFileKey, .fileSizeKey],
                            options: [.skipsHiddenFiles, .skipsPackageDescendants]
                        )
                        var map: [String: URL] = [:]
                        var items: [[String: Any]] = []
                        let filtered = urls.filter { url in
                            (try? url.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true &&
                            Self.supportedFolderExtensions.contains(url.pathExtension.lowercased())
                        }.sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
                        for url in filtered.prefix(400) {
                            let name = url.lastPathComponent
                            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
                            map[name] = url
                            items.append(["name": name, "size": size])
                        }
                        var cullObj: Any = [String: Any]()
                        let sidecar = root.appendingPathComponent(".forma-cull.json")
                        if let sideData = try? Data(contentsOf: sidecar), sideData.count <= 8_000_000,
                           let parsed = try? JSONSerialization.jsonObject(with: sideData) as? [String: Any] {
                            cullObj = parsed
                        }
                        let payload: [String: Any] = ["folderName": root.lastPathComponent, "items": items, "cull": cullObj]
                        let json = try JSONSerialization.data(withJSONObject: payload)
                        let jsonStr = String(decoding: json, as: UTF8.self)
                        let finalMap = map
                        await MainActor.run { [weak self] in
                            self?.folderRoot = root
                            self?.folderFiles = finalMap
                            replyHandler(jsonStr, nil)
                        }
                    } catch {
                        await MainActor.run { replyHandler(nil, error.localizedDescription) }
                    }
                }
            }
        case "folder-thumb":
            guard let name = body["name"], let url = folderFiles[name] else { replyHandler("", nil); return true }
            Task.detached {
                let b64 = Self.makeThumbnailBase64(for: url) ?? ""
                await MainActor.run { replyHandler(b64, nil) }
            }
        case "folder-read":
            guard let name = body["name"], let url = folderFiles[name] else {
                replyHandler(nil, "Photo is not in the active folder."); return true
            }
            Task.detached {
                do {
                    let data = try Data(contentsOf: url, options: .mappedIfSafe)
                    let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
                    let json = try JSONSerialization.data(withJSONObject: [
                        "name": name, "mime": mime, "data": data.base64EncodedString(),
                    ])
                    let jsonStr = String(decoding: json, as: UTF8.self)
                    await MainActor.run { replyHandler(jsonStr, nil) }
                } catch {
                    await MainActor.run { replyHandler(nil, error.localizedDescription) }
                }
            }
        case "folder-save-cull":
            guard let root = folderRoot, let text = body["data"] else { replyHandler(false, nil); return true }
            let raw = Data(text.utf8)
            guard raw.count <= 8_000_000, (try? JSONSerialization.jsonObject(with: raw)) is [String: Any] else {
                replyHandler(nil, "Invalid culling sidecar payload."); return true
            }
            Task.detached {
                do {
                    try raw.write(to: root.appendingPathComponent(".forma-cull.json"), options: .atomic)
                    await MainActor.run { replyHandler(true, nil) }
                } catch {
                    await MainActor.run { replyHandler(nil, error.localizedDescription) }
                }
            }
        default:
            return false
        }
        return true
    }

    nonisolated private static func makeThumbnailBase64(for url: URL) -> String? {
        let ext = url.pathExtension.lowercased()
        if ext == "fphoto" || ext == "json" { return nil }
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let opts: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: 160,
            kCGImageSourceCreateThumbnailWithTransform: true,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
        let out = NSMutableData()
        guard let dest = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(dest, cg, [kCGImageDestinationLossyCompressionQuality: 0.72] as CFDictionary)
        guard CGImageDestinationFinalize(dest) else { return nil }
        return (out as Data).base64EncodedString()
    }

    private func tryNativeCommand(_ body: [String: String], replyHandler: @escaping (Any?, String?) -> Void) -> Bool {
        let action = body["action"]
        guard ["make-mask", "native-register", "native-unregister", "native-clear", "native-render", "native-export", "native-decode"].contains(action ?? "") else { return false }
        Task {
            do {
                if action == "native-clear" {
                    await nativeEngine.clear()
                    replyHandler(true, nil)
                    return
                }
                if action == "native-unregister", let id = body["id"] {
                    await nativeEngine.unregister(id: id)
                    replyHandler(true, nil)
                    return
                }
                if action == "make-mask", let encoded = body["data"], let kind = body["kind"] {
                    let png = try await nativeEngine.mask(encoded: encoded, kind: kind)
                    replyHandler(png.base64EncodedString(), nil)
                    return
                }
                if action == "native-register", let id = body["id"], let encoded = body["data"] {
                    let info = try await nativeEngine.register(encoded: encoded, id: id)
                    replyHandler(info, nil)
                    return
                }
                guard let rawSettings = body["settings"]?.data(using: .utf8), rawSettings.count < 20_000_000 else {
                    replyHandler(nil, "Invalid native photo settings.")
                    return
                }
                let settings = try JSONDecoder().decode(PhotoNativeSettings.self, from: rawSettings)
                let purpose = action == "native-export" ? "export" : body["purpose"] == "compose" ? "compose" : "preview"
                if action == "native-decode", let encoded = body["data"] {
                    let png = try await nativeEngine.render(encoded: encoded, settings: settings, purpose: purpose)
                    replyHandler(png.base64EncodedString(), nil)
                    return
                }
                guard let id = body["id"] else { replyHandler(nil, "Missing photo asset."); return }
                let output = try await nativeEngine.render(id: id, settings: settings, purpose: purpose)
                if action == "native-export", let name = body["name"] {
                    save(output, named: name, replyHandler: replyHandler)
                } else {
                    replyHandler(output.base64EncodedString(), nil)
                }
            } catch { replyHandler(nil, error.localizedDescription) }
        }
        return true
    }

    private func save(_ bytes: Data, named name: String, replyHandler: @escaping (Any?, String?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (name as NSString).lastPathComponent
        let ext = (name as NSString).pathExtension.lowercased()
        guard ["fphoto", "png", "psd", "jpg", "jpeg", "gif", "webp", "json", "bmp", "tif", "tiff", "zip", "heic"].contains(ext)
        else { replyHandler(nil, "Unsupported export format."); return }
        if let type = UTType(filenameExtension: ext) { panel.allowedContentTypes = [type] }
        let isProject = ext == "fphoto"
        panel.title = isProject ? "Save Project" : "Export Image"
        if isProject, let projectURL {
            panel.directoryURL = projectURL.deletingLastPathComponent()
            panel.nameFieldStringValue = projectURL.lastPathComponent
        }
        panel.beginSheetModal(for: window) { result in
            guard result == .OK, let url = panel.url else { replyHandler(false, nil); return }
            if ext != "fphoto", url.resolvingSymlinksInPath().standardizedFileURL == self.source?.resolvingSymlinksInPath().standardizedFileURL {
                replyHandler(nil, "Choose a different filename to preserve the original."); return
            }
            let same = self.projectURL?.resolvingSymlinksInPath() == url.resolvingSymlinksInPath()
            do {
                if isProject && same {
                    self.projectRevision = try FormaRevision.replace(bytes, at: url, expected: self.projectRevision)
                } else {
                    try bytes.write(to: url, options: .atomic)
                    if isProject { self.projectRevision = FormaRevision(url) }
                }
                if isProject {
                    self.projectURL = url
                    self.window.title = url.lastPathComponent + " — Forma Photo"
                }
                replyHandler(true, nil)
            } catch is FormaRevision.Conflict {
                let disk = FormaRevision(url)
                let alert = NSAlert()
                alert.messageText = "This project changed on disk"
                alert.informativeText = "Save a separate copy to keep both edits, or replace the disk version."
                alert.addButton(withTitle: "Save a Copy…")
                alert.addButton(withTitle: "Cancel")
                alert.addButton(withTitle: "Overwrite")
                alert.beginSheetModal(for: self.window) { response in
                    if response == .alertFirstButtonReturn {
                        let copy = NSSavePanel()
                        copy.nameFieldStringValue = url.deletingPathExtension().lastPathComponent + " copy.fphoto"
                        copy.directoryURL = url.deletingLastPathComponent()
                        copy.allowedContentTypes = panel.allowedContentTypes
                        copy.beginSheetModal(for: self.window) { result in
                            guard result == .OK, let target = copy.url,
                                  target.resolvingSymlinksInPath() != url.resolvingSymlinksInPath() else {
                                replyHandler(false, nil); return
                            }
                            do {
                                try bytes.write(to: target, options: .atomic)
                                self.projectURL = target
                                self.projectRevision = FormaRevision(target)
                                self.window.title = target.lastPathComponent + " — Forma Photo"
                                replyHandler(true, nil)
                            } catch { replyHandler(nil, error.localizedDescription) }
                        }
                    } else if response == .alertThirdButtonReturn {
                        do {
                            self.projectRevision = try FormaRevision.replace(bytes, at: url, expected: disk)
                            replyHandler(true, nil)
                        } catch { replyHandler(nil, "Project changed again. Save a copy.") }
                    } else { replyHandler(false, nil) }
                }
            } catch { replyHandler(nil, error.localizedDescription) }
        }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "Cancel")
        alert.addButton(withTitle: "Continue")
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertSecondButtonReturn) }
    }

    func show(_ error: Error) {
        let detail = (error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription
        NSLog("Forma Photo: %@", detail)
        let alert = NSAlert()
        alert.messageText = "Could not open image"
        alert.informativeText = detail
        alert.beginSheetModal(for: window)
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if closing { return true }
        web.evaluateJavaScript("Boolean(window.formaPhoto?.isDirty())") { dirty, _ in
            if dirty as? Bool == true {
                let alert = NSAlert()
                alert.messageText = "Close this project without saving your changes?"
                alert.addButton(withTitle: "Keep Editing")
                alert.addButton(withTitle: "Discard Changes")
                guard alert.runModal() == .alertSecondButtonReturn else { return }
            }
            self.closing = true
            self.window.close()
        }
        return false
    }

    func windowWillClose(_ notification: Notification) {
        web.configuration.userContentController.removeScriptMessageHandler(forName: "photo", contentWorld: .page)
        Task { await nativeEngine.clear() }
        onClose?()
    }
}
