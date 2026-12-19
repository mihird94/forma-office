import Cocoa
import WebKit
import PDFKit

@main
struct PDFRedactionTests {
    @MainActor static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task { @MainActor in
            do {
                let frame = NSRect(x: 0, y: 0, width: 320, height: 240)
                let window = NSWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: false)
                let view = WKWebView(frame: frame)
                window.contentView = view
                window.orderFront(nil)
                view.loadHTMLString("<html><body>Forma PDF test</body></html>", baseURL: nil)
                try await Task.sleep(nanoseconds: 400_000_000)
                let script = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
                _ = try await view.evaluateJavaScript(script + "\ntrue")
                print("Fixture loaded")
                fflush(stdout)
                let value = try await view.callAsyncJavaScript("return await Promise.race([window.testRedaction(),new Promise((_,reject)=>setTimeout(()=>reject(Error(window.step||'timeout')),12000))])", arguments: [:], in: nil, contentWorld: .page)
                guard let encoded = value as? String, let bytes = Data(base64Encoded: encoded), let result = PDFDocument(data: bytes),
                      result.pageCount == 3, let first = result.page(at: 0), first.annotations.isEmpty,
                      first.bounds(for: .mediaBox).size == CGSize(width: 540, height: 360),
                      result.string?.contains("MASK-") != true, result.string?.contains("KEEP-PUBLIC") == true,
                      result.documentAttributes?[PDFDocumentAttribute.titleAttribute] as? String != "PRIVATE-TITLE"
                else { throw CocoaError(.fileReadCorruptFile) }
                let preview = first.thumbnail(of: CGSize(width: 540, height: 360), for: .mediaBox)
                guard let bitmap = NSBitmapImageRep(data: preview.tiffRepresentation!),
                      let pixel = bitmap.colorAt(x: bitmap.pixelsWide / 2, y: bitmap.pixelsHigh / 2)?.usingColorSpace(.deviceRGB),
                      pixel.redComponent < 0.05, pixel.greenComponent < 0.05, pixel.blueComponent < 0.05 else {
                    throw CocoaError(.fileReadCorruptFile)
                }
                print("WebKit redaction and PDFKit inspection passed")
                exit(0)
            } catch {
                print((error as NSError).userInfo)
                exit(1)
            }
        }
        app.run()
    }
}
