import Cocoa
import UniformTypeIdentifiers

@main
@MainActor
final class FormaPhoto: NSObject, NSApplicationDelegate {
    private lazy var assets = PhotoAssets(root: Bundle.main.resourceURL!.appendingPathComponent("web"))
    private var windows: [PhotoWindow] = []
    private var active: PhotoWindow? { windows.first { $0.window == NSApp.keyWindow } }

    static func main() {
        let app = NSApplication.shared
        let delegate = FormaPhoto()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let main = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = main.addItem(withTitle: title, action: nil, keyEquivalent: "")
            let sub = NSMenu(title: title)
            item.submenu = sub
            return sub
        }
        let app = menu("Forma Photo")
        app.addItem(withTitle: "Quit Forma Photo", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu("File")
        file.addItem(withTitle: "New", action: #selector(newDocument), keyEquivalent: "n").target = self
        file.addItem(withTitle: "Open…", action: #selector(openDocument), keyEquivalent: "o").target = self
        file.addItem(withTitle: "Open Folder…", action: #selector(openFolderMenuAction), keyEquivalent: "O").target = self
        file.addItem(withTitle: "Save Project…", action: #selector(saveProject), keyEquivalent: "s").target = self
        file.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        let edit = menu("Edit")
        for (title, command, key) in [("Cut", "cut:", "x"), ("Copy", "copy:", "c"), ("Paste", "paste:", "v"), ("Select All", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: Selector(command), keyEquivalent: key)
        }
        NSApp.mainMenu = main
        if windows.isEmpty { newDocument() }
        NSApp.activate(ignoringOtherApps: true)
    }

    func application(_ application: NSApplication, open urls: [URL]) { urls.filter(\.isFileURL).forEach { open($0) } }
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { newDocument() }
        return true
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard !windows.isEmpty else { return .terminateNow }
        Task {
            for item in windows {
                if let dirty = try? await item.web.evaluateJavaScript("Boolean(window.formaPhoto?.isDirty())") as? Bool, dirty {
                    let alert = NSAlert()
                    alert.messageText = "Quit and discard unsaved changes?"
                    alert.addButton(withTitle: "Keep Editing")
                    alert.addButton(withTitle: "Discard Changes and Quit")
                    sender.reply(toApplicationShouldTerminate: alert.runModal() == .alertSecondButtonReturn)
                    return
                }
            }
            sender.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }
    @objc private func newDocument() { open(nil) }
    @objc private func saveProject() { active?.web.evaluateJavaScript("document.getElementById('photo-save').click()") }
    @objc private func openFolderMenuAction() {
        if active == nil { newDocument() }
        active?.web.evaluateJavaScript("document.getElementById('photo-folder')?.click()")
    }
    @objc private func openDocument() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image, .json] + ["fphoto", "psd"].compactMap { UTType(filenameExtension: $0) }
        panel.allowsMultipleSelection = true
        if panel.runModal() == .OK { panel.urls.forEach { open($0) } }
    }
    private func open(_ url: URL?) {
        let editor = PhotoWindow(source: url, assets: assets)
        windows.append(editor)
        editor.onOpen = { [weak self] in self?.openDocument() }
        editor.onClose = { [weak self, weak editor] in self?.windows.removeAll { $0 === editor } }
        editor.window.makeKeyAndOrderFront(nil)
    }
}
