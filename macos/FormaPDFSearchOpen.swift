import AppKit

/// A standard open-documents event keeps the destination attached to the file,
/// including when Launch Services starts Forma PDF for the first time.
enum FormaPDFSearchOpen {
    private static let pageKeyword: AEKeyword = 0x46706765 // 'Fpge'

    static func pageNumber(in sectionLabel: String) -> Int32? {
        guard sectionLabel.hasPrefix("Page "),
              let page = Int32(sectionLabel.dropFirst(5)), page > 0,
              sectionLabel == "Page \(page)" else { return nil }
        return page
    }

    static func event(file: URL, sectionLabel: String) -> NSAppleEventDescriptor? {
        guard file.isFileURL, file.pathExtension.lowercased() == "pdf",
              let page = pageNumber(in: sectionLabel) else { return nil }
        let event = NSAppleEventDescriptor(eventClass: AEEventClass(kCoreEventClass),
                                           eventID: AEEventID(kAEOpenDocuments),
                                           targetDescriptor: nil,
                                           returnID: AEReturnID(kAutoGenerateReturnID),
                                           transactionID: AETransactionID(kAnyTransactionID))
        let files = NSAppleEventDescriptor.list()
        files.insert(NSAppleEventDescriptor(fileURL: file), at: 1)
        event.setParam(files, forKeyword: AEKeyword(keyDirectObject))
        event.setParam(NSAppleEventDescriptor(int32: page), forKeyword: pageKeyword)
        return event
    }

    static func page(in event: NSAppleEventDescriptor?, for file: URL) -> Int? {
        guard let event, event.eventClass == kCoreEventClass, event.eventID == kAEOpenDocuments,
              let files = event.paramDescriptor(forKeyword: AEKeyword(keyDirectObject)),
              files.numberOfItems == 1, let source = files.atIndex(1)?.fileURLValue,
              source.standardizedFileURL == file.standardizedFileURL,
              let page = event.paramDescriptor(forKeyword: pageKeyword)?.int32Value,
              page > 0 else { return nil }
        return Int(page)
    }
}
