import Foundation

@main struct WebAssetSnapshotTests {
    static func main() throws {
        let fm = FileManager.default
        let scratch = fm.temporaryDirectory.appendingPathComponent("forma-assets-\(UUID().uuidString)")
        defer { try? fm.removeItem(at: scratch) }
        let web = scratch.appendingPathComponent("web")
        let oldAssets = web.appendingPathComponent("assets")
        try fm.createDirectory(at: oldAssets, withIntermediateDirectories: true)
        try Data("old entry".utf8).write(to: web.appendingPathComponent("index.html"))
        try Data("old module".utf8).write(to: oldAssets.appendingPathComponent("docx-old.js"))
        let secret = scratch.appendingPathComponent("outside.js")
        try Data("secret".utf8).write(to: secret)
        try fm.createSymbolicLink(at: oldAssets.appendingPathComponent("link.js"), withDestinationURL: secret)
        let old = FormaWebAssetSnapshot(root: web)
        try fm.moveItem(at: web, to: scratch.appendingPathComponent("old-web"))
        try fm.createDirectory(at: web.appendingPathComponent("assets"), withIntermediateDirectories: true)
        try Data("new entry".utf8).write(to: web.appendingPathComponent("index.html"))
        try Data("new module".utf8).write(to: web.appendingPathComponent("assets/docx-new.js"))
        let new = FormaWebAssetSnapshot(root: web)
        precondition(String(decoding: old.data(for: "assets/docx-old.js")!, as: UTF8.self) == "old module")
        precondition(old.data(for: "assets/docx-new.js") == nil && new.data(for: "assets/docx-old.js") == nil)
        precondition(String(decoding: new.data(for: "index.html")!, as: UTF8.self) == "new entry")
        precondition(old.data(for: "assets/link.js") == nil && old.data(for: "../outside.js") == nil)
        print("Web asset snapshot tests passed")
    }
}
