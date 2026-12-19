/// One query may finish its two passes in either order.
struct FormaSearchPasses<Hit> {
    private var lexical: [Hit]?
    private var hasHybridHits = false
    private var hybridFinished = false
    private var hybridFailed = false

    mutating func receive(_ hits: [Hit]?, hybrid: Bool) -> (hits: [Hit], finished: Bool, unavailable: Bool)? {
        if hasHybridHits { return nil }
        if hybrid {
            if let hits, !hits.isEmpty {
                hasHybridHits = true
                return (hits, true, false)
            }
            hybridFailed = hits == nil
            hybridFinished = true
        } else {
            lexical = hits
        }
        let finished = hybridFinished
        return (lexical ?? [], finished, hybridFailed && (lexical?.isEmpty ?? true))
    }
}
