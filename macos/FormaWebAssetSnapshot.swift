import Foundation

/// Captures one coherent app asset set for the lifetime of the process.
/// This keeps already-open windows working when an installed bundle is replaced.
struct FormaWebAssetSnapshot: Sendable {
    private let files: [String: Data]

    init(root: URL) {
        let canonicalRoot = root.resolvingSymlinksInPath().standardizedFileURL
        let prefix = canonicalRoot.path + "/"
        var loaded: [String: Data] = [:]
        if let entries = FileManager.default.enumerator(at: canonicalRoot,
                                                       includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey],
                                                       options: [.skipsHiddenFiles]) {
            for case let candidate as URL in entries {
                guard let values = try? candidate.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey]),
                      values.isRegularFile == true, values.isSymbolicLink != true else { continue }
                let resolved = candidate.resolvingSymlinksInPath().standardizedFileURL
                guard resolved.path.hasPrefix(prefix), let data = try? Data(contentsOf: resolved) else { continue }
                loaded[String(resolved.path.dropFirst(prefix.count))] = data
            }
        }
        files = loaded
    }

    func data(for path: String) -> Data? {
        guard !path.hasPrefix("/"), !path.split(separator: "/").contains("..") else { return nil }
        return files[path]
    }
}
