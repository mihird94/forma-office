import Foundation

@main
struct FileWatcherTests {
    @MainActor
    static func main() async throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        try Data("initial".utf8).write(to: url)
        var changes = [String]()
        let watcher = FormaFileWatcher { changes.append($0) }
        watcher.watch([url.path])
        watcher.beginWrite(url.path)
        watcher.beginWrite(url.path)
        try Data("save".utf8).write(to: url, options: .atomic)
        watcher.endWrite(url.path)
        try Data("save again".utf8).write(to: url, options: .atomic)
        watcher.endWrite(url.path)
        try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: url.path)
        try await Task.sleep(nanoseconds: 150_000_000)
        precondition(changes.isEmpty, "Self-save or permissions change raised an alert")
        for option: Data.WritingOptions in [.atomic, .atomic, []] {
            changes.removeAll()
            try Data(UUID().uuidString.utf8).write(to: url, options: option)
            for _ in 0..<50 where changes.isEmpty { try await Task.sleep(nanoseconds: 20_000_000) }
            precondition(changes.first == url.path, "External edit missed")
        }
        try FileManager.default.removeItem(at: url)
        try await Task.sleep(nanoseconds: 150_000_000)
        try Data("recreated".utf8).write(to: url)
        try await Task.sleep(nanoseconds: 1_300_000_000)
        changes.removeAll()
        try Data("recreated edit".utf8).write(to: url)
        try await Task.sleep(nanoseconds: 150_000_000)
        precondition(!changes.isEmpty)
        watcher.watch([])
        changes.removeAll()
        try Data("closed".utf8).write(to: url, options: .atomic)
        try await Task.sleep(nanoseconds: 150_000_000)
        precondition(changes.isEmpty)
        print("File watcher tests passed")
    }
}
