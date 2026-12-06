// Run with the production bundle, an image fixture and optionally a layered project or PSD.
import Cocoa
import WebKit

@main
struct PhotoWindowTests {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in
            do {
                let args = CommandLine.arguments
                guard args.count >= 3 else { throw CocoaError(.fileNoSuchFile) }
                let root = URL(fileURLWithPath: args[1]).appendingPathComponent("Contents/Resources/web")
                let assets = PhotoAssets(root: root)
                let board = NSPasteboard.withUniqueName()
                defer { board.releaseGlobally() }
                for path in args.dropFirst(2) {
                    let file = URL(fileURLWithPath: path)
                    let original = try Data(contentsOf: file)
                    let start = ContinuousClock.now
                    let editor = PhotoWindow(source: file, assets: assets, pasteboard: board)
                    editor.window.orderFront(nil)
                    let title = file.deletingPathExtension().lastPathComponent
                    var ready = false
                    for _ in 0..<150 {
                        try await Task.sleep(nanoseconds: 100_000_000)
                        if let actual = try? await editor.web.evaluateJavaScript("document.querySelector('#photo-title')?.textContent") as? String,
                           actual == title { ready = true; break }
                    }
                    guard ready else {
                        let diagnostic = try? await editor.web.evaluateJavaScript("JSON.stringify([document.readyState,typeof window.Layers,typeof window.formaPhoto, document.body.innerText.slice(0,200)])")
                        throw NSError(domain: "PhotoSmoke", code: 1, userInfo: [NSLocalizedDescriptionKey: "Failed to open \(path): \(String(describing: diagnostic))"])
                    }
                    let importTime = start.duration(to: .now)
                    if ["heic", "heif"].contains(file.pathExtension.lowercased()) {
                        let directImage = try await editor.web.evaluateJavaScript(
                            "AppConfig.layer.type === 'image' && AppConfig.layer.link.src.startsWith('data:image/heic;')"
                        ) as? Bool
                        guard directImage == true else {
                            throw NSError(domain: "PhotoSmoke", code: 3, userInfo: [NSLocalizedDescriptionKey: "HEIC was transcoded on open"])
                        }
                    }
                    let canDevelop = try await editor.web.evaluateJavaScript(
                        "AppConfig.layers.some(layer => layer.type === 'image' && layer.link && !layer.is_vector)"
                    ) as? Bool
                    if canDevelop == true {
                        // Switch as soon as the project title appears. The editor's
                        // image may still be decoding at the first animation frame.
                        _ = try await editor.web.evaluateJavaScript("document.getElementById('photo-develop').click()")
                        var painted = false
                        for _ in 0..<150 {
                            painted = try await editor.web.evaluateJavaScript(
                                "Boolean(document.getElementById('develop-workspace').dataset.previewRevision)"
                            ) as? Bool == true
                            if painted { break }
                            try await Task.sleep(for: .milliseconds(100))
                        }
                        guard painted else {
                            throw NSError(domain: "PhotoSmoke", code: 4, userInfo: [NSLocalizedDescriptionKey: "Develop preview did not render for \(path)"])
                        }
                        _ = try await editor.web.evaluateJavaScript("document.getElementById('photo-compose').click()")
                    }
                    board.clearContents()
                    _ = try await editor.web.evaluateJavaScript("document.getElementById('photo-copy').click()")
                    for _ in 0..<200 where board.data(forType: .png) == nil {
                        try await Task.sleep(nanoseconds: 100_000_000)
                    }
                    let layers = try await editor.web.evaluateJavaScript("AppConfig.layers.length")
                    let size = try await editor.web.evaluateJavaScript("[AppConfig.WIDTH, AppConfig.HEIGHT]") as? [Int]
                    guard let png = board.data(forType: .png), let image = NSBitmapImageRep(data: png),
                          size == [image.pixelsWide, image.pixelsHigh], original == (try Data(contentsOf: file))
                    else { throw NSError(domain: "PhotoSmoke", code: 2, userInfo: [NSLocalizedDescriptionKey: "Copy PNG or source integrity failed for \(path)"]) }
                    print("\(file.lastPathComponent): opened in \(importTime), \(layers ?? 0) layer(s), copied \(image.pixelsWide) × \(image.pixelsHigh) PNG; source preserved.")
                    if file.pathExtension == "fphoto" {
                        let controls = try await editor.web.callAsyncJavaScript("""
                            const brush = AppConfig.layers.find(layer => layer.type === 'brush');
                            const image = AppConfig.layers.find(layer => layer.type === 'image' && layer.visible);
                            if (!brush || !image) return false;
                            await Layers.select(brush.id);
                            if (document.getElementById('photo-layer-help').hidden) throw new Error('Layer help is hidden');
                            Layers.Base_gui.modules['effects/dither'].dither();
                            await new Promise(requestAnimationFrame);
                            const error = document.querySelector('.ajs-error')?.textContent ?? '';
                            if (!error.includes(image.name)) throw new Error('No guidance for the pixel-only tool');
                            document.getElementById('photo-select-image').click();
                            await new Promise(requestAnimationFrame);
                            if (AppConfig.layer !== image) throw new Error('Select Photo did not choose the image');
                            await Layers.select(brush.id);
                            document.getElementById('photo-rasterize').click();
                            for (let i = 0; i < 100 && AppConfig.layers.includes(brush); i++) {
                                await new Promise(requestAnimationFrame);
                            }
                            if (AppConfig.layer.type !== 'image' || AppConfig.layers.includes(brush)) {
                                throw new Error('Rasterize Layer did not convert the brush');
                            }
                            return true;
                            """, arguments: [:], in: nil, contentWorld: .page) as? Bool
                        if controls == true { print("Brush layer: pixel-tool guidance, Select Photo, and Rasterize Layer passed.") }
                    }
                    editor.window.close()
                }
                exit(0)
            } catch {
                FileHandle.standardError.write(Data("\(error.localizedDescription)\n".utf8))
                exit(1)
            }
        }
        app.run()
    }
}
