import Foundation
import Darwin

struct FormaRevision: Equatable, Sendable {
    let device: dev_t
    let inode: ino_t
    let size: off_t
    let seconds: Int
    let nanos: Int

    init?(_ url: URL) {
        var info = stat()
        guard lstat(url.path, &info) == 0, info.st_mode & S_IFMT == S_IFREG else { return nil }
        device = info.st_dev
        inode = info.st_ino
        size = info.st_size
        seconds = info.st_mtimespec.tv_sec
        nanos = info.st_mtimespec.tv_nsec
    }

    enum Conflict: Error { case changed }
    private static let lock = NSLock()

    // Stage the expensive write before the final revision check. Serialize competing windows.
    static func replace(_ data: Data, at url: URL, expected: FormaRevision?) throws -> FormaRevision {
        let temp = url.deletingLastPathComponent().appendingPathComponent(".forma-" + UUID().uuidString)
        guard access(url.path, W_OK) == 0 else { throw CocoaError(.fileWriteNoPermission) }
        let fd = open(temp.path, O_CREAT | O_EXCL | O_WRONLY, 0o600)
        guard fd >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        defer { try? FileManager.default.removeItem(at: temp) }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        try handle.write(contentsOf: data)
        try handle.close()
        if let attrs = try? FileManager.default.attributesOfItem(atPath: url.path),
           let permissions = attrs[.posixPermissions] {
            try FileManager.default.setAttributes([.posixPermissions: permissions], ofItemAtPath: temp.path)
        }
        lock.lock()
        defer { lock.unlock() }
        guard let expected, FormaRevision(url) == expected, let written = FormaRevision(temp) else {
            throw Conflict.changed
        }
        guard rename(temp.path, url.path) == 0 else {
            throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO)
        }
        return written
    }
}
