import Foundation
@main
struct RevisionTests {
    static func main() throws {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: url) }
        try Data("one".utf8).write(to: url)
        let first = FormaRevision(url)
        let next = try FormaRevision.replace(Data("two".utf8), at: url, expected: first)
        precondition(next == FormaRevision(url))
        do {
            _ = try FormaRevision.replace(Data("bad".utf8), at: url, expected: first)
            fatalError("A stale window wrote to disk")
        } catch is FormaRevision.Conflict {}
        let actual = try Data(contentsOf: url)
        precondition(actual == Data("two".utf8))
        var search = FormaSearchPasses<Int>()
        precondition(search.receive([2], hybrid: true)?.hits == [2])
        precondition(search.receive([1], hybrid: false) == nil)
        search = FormaSearchPasses()
        precondition(search.receive([3], hybrid: false)?.finished == false)
        precondition(search.receive(nil, hybrid: true)?.hits == [3])
        search = FormaSearchPasses()
        precondition(search.receive(nil, hybrid: true)?.unavailable == true)
        precondition(search.receive([4], hybrid: false)?.hits == [4])
        search = FormaSearchPasses()
        precondition(search.receive([], hybrid: true)?.unavailable == false)
        precondition(search.receive([5], hybrid: false)?.hits == [5])
        print("Revision and search pass tests passed")
    }
}
