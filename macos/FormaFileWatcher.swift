import Foundation
import Darwin

/// One window's open files. Atomic saves replace the inode watched by Dispatch.
@MainActor
final class FormaFileWatcher {
    private var retry: Task<Void, Never>?
    private var paths = Set<String>()
    private var sources: [String: DispatchSourceFileSystemObject] = [:]
    private var writes: [String: Int] = [:]
    private let changed: (String) -> Void

    init(changed: @escaping (String) -> Void) {
        self.changed = changed
    }

    func watch(_ next: Set<String>) {
        for path in paths.subtracting(next) {
            sources.removeValue(forKey: path)?.cancel()
        }
        paths = next
        for path in paths { attach(path) }
    }

    func beginWrite(_ path: String) {
        writes[path, default: 0] += 1
        sources.removeValue(forKey: path)?.cancel()
    }

    func endWrite(_ path: String) {
        guard let count = writes[path] else { return }
        if count > 1 {
            writes[path] = count - 1
            return
        }
        writes.removeValue(forKey: path)
        attach(path)
    }

    private func attach(_ path: String) {
        guard paths.contains(path), writes[path] == nil, sources[path] == nil else { return }
        let fd = open(path, O_EVTONLY | O_NOFOLLOW)
        guard fd >= 0 else {
            // Some editors unlink and recreate in separate operations.
            if retry == nil {
                retry = Task { [weak self] in
                    try? await Task.sleep(nanoseconds: 1_000_000_000)
                    guard let self else { return }
                    self.retry = nil
                    for pending in self.paths where self.sources[pending] == nil && self.writes[pending] == nil {
                        self.attach(pending)
                        if self.sources[pending] != nil { self.changed(pending) }
                    }
                }
            }
            return
        }
        let source = DispatchSource.makeFileSystemObjectSource(
            fileDescriptor: fd, eventMask: [.write, .extend, .rename, .delete], queue: .main
        )
        source.setCancelHandler { close(fd) }
        source.setEventHandler { [weak self] in
            guard let self, let current = self.sources[path], current.handle == UInt(fd) else { return }
            if !current.data.intersection([.delete, .rename]).isEmpty {
                self.sources.removeValue(forKey: path)?.cancel()
                self.attach(path)
            }
            self.changed(path)
        }
        sources[path] = source
        source.resume()
    }
}
