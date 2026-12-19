import Cocoa
import WebKit

@main
struct EditorSmokeTests {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in
            let kind = CommandLine.arguments[1]
            let url = URL(fileURLWithPath: CommandLine.arguments[2])
            let start = ContinuousClock.now
            let host = FormaWindowController(appKind: kind, displayName: "Forma temporary check",
                initialFileId: nil, cascadeOffset: 0, onOpenNewWindow: { _ in },
                onRequestOpenDialog: { _ in }, onClose: { _ in })
            let web = host.webView
            func ready(_ expression: String) async throws {
                for _ in 0..<200 {
                    if (try? await web.evaluateJavaScript("Boolean(" + expression + ")") as? Bool) == true { return }
                    try await Task.sleep(nanoseconds: 60_000_000)
                }
                let body = try await web.evaluateJavaScript("document.body.innerText.slice(0,650)")
                print("Timed out waiting for \(expression). \(body ?? "")")
                throw CocoaError(.fileReadUnknown)
            }
            do {
                try await ready("window.__formaOpenNativeStream")
                let mounted = start.duration(to: .now)
                host.enqueueOpenURL(url)
                let selector = ["docs": ".ProseMirror", "slides": "textarea[placeholder*='presenter']",
                                "lab": ".forma-py-textarea", "pdf": "canvas", "canvas": "svg text",
                                "sheets": "input"] [kind]!
                try await ready("document.querySelector(\".forma-file-tab\") && document.querySelector(\"\(selector)\")")
                let opened = start.duration(to: .now)
                try await Task.sleep(nanoseconds: 300_000_000)
                let original = try Data(contentsOf: url)
                if kind == "docs" || kind == "lab" {
                    let edit = kind == "docs"
                        ? "const el = document.querySelector('.ProseMirror'); el.focus(); document.execCommand('insertText',false,'Ready ');"
                        : "const el = document.querySelector('.forma-py-textarea'); el.focus(); el.dispatchEvent(new KeyboardEvent('keydown',{key:'/',metaKey:true,bubbles:true}));"
                    _ = try await web.evaluateJavaScript("(() => { \(edit) return true })()")
                    try await Task.sleep(nanoseconds: 350_000_000)
                    _ = try await web.evaluateJavaScript("window.__formaSaveActive();true")
                    try await ready("document.body.innerText.includes('Saved \(url.lastPathComponent)')")
                    let changed = try Data(contentsOf: url)
                    guard original != changed else { throw CocoaError(.fileWriteUnknown) }
                    if kind == "lab" && !(String(decoding: changed, as: UTF8.self).contains("# print")) { throw CocoaError(.fileWriteUnknown) }
                    try await ready("!document.body.innerText.includes('External edit detected')")
                }
                try original.write(to: url, options: .atomic)
                try await ready("document.body.innerText.includes('External edit detected')")
                if kind == "lab" {
                    _ = try await web.evaluateJavaScript("window.__formaSaveActive();true")
                    try await ready("document.querySelector('dialog[open]')")
                    _ = try await web.evaluateJavaScript("document.querySelector('dialog button').click();true")
                    try await Task.sleep(nanoseconds: 150_000_000)
                    guard try Data(contentsOf: url) == original else { throw CocoaError(.fileWriteUnknown) }
                    print("Cancelled conflicting save preserved the external notebook")
                    _ = try await web.evaluateJavaScript("window.__formaSaveActive();true")
                    try await ready("document.querySelector('dialog[open]')")
                    try original.write(to: url, options: .atomic)
                    _ = try await web.evaluateJavaScript("Array.from(document.querySelectorAll('dialog button')).find(b=>b.textContent==='Overwrite').click();true")
                    try await ready("document.body.innerText.includes('changed again')")
                    guard try Data(contentsOf: url) == original else { throw CocoaError(.fileWriteUnknown) }
                    print("Second change during the decision blocked overwrite")
                }
                _ = try await web.evaluateJavaScript("window.confirm=()=>true;Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Reload from Disk').click();true")
                try await ready("!document.body.innerText.includes('External edit detected') && document.querySelector(\"\(selector)\")")
                if kind == "lab" { try await ready("document.querySelector('.forma-py-textarea').value.startsWith('print')") }
                if kind == "docs" { try await ready("document.querySelector('.ProseMirror').innerText.includes('Original') && !document.querySelector('.ProseMirror').innerText.includes('Ready')") }
                print("\(kind) mounted \(mounted), first editor \(opened), external edit and reload passed")
                exit(0)
            } catch {
                print("\(kind) failed \(error)")
                exit(1)
            }
        }
        app.run()
    }
}
