# Forma Office enhancement review

Working tree based on `b275042` on main. This review covers source, automated tests and build output for eight apps. This is the original review. The implementation notes below supersede the proposed work in the table.

## Implementation and checks

- The shared host stages writes and verifies the device, file identifier, size and modification time before replacing the target. The watcher retries after delayed recreation. Save conflicts offer a copy, reload or explicit overwrite. Photo checks project revisions separately. A filesystem revision check cannot exclude an external writer racing the final rename.
- Lab displays its disk filename and offers Save a Copy. Sheets offers XLSX when delimited export would lose formulas or sheets. Docs imports and exports Word text comments, including repeated quotes and resolution state. Slides supports image relinking. Linked diagrams carry their Forma identifiers in DOCX and PPTX image descriptions. Refresh requires access to the source board.
- Canvas preserves embedded image transforms and offers a native copy for unsupported images. Search keeps useful keyword matches when the hybrid pass fails. PDF requires all marked pages to render before committing a redaction.
- Run `node scripts/verify-editors.mjs` for fresh WebKit processes using installed resources and disposable workspaces. Run `node scripts/verify-redaction.mjs` for rotated, cropped and form-bearing PDF pages and an injected page-render failure. PDFKit checks the output independently.
- Automated checks cover Forma import and export. The Word and Excalidraw applications were unavailable. Full interoperability with those editors, multi-user file providers and every style of document annotation remains unverified.

## Original priorities

**Protect work when a file changes on disk.** Six editors share the same macOS host. One change there improves everyday use in Docs, Sheets, Slides, Lab, Canvas and PDF. Photo has its own window and save code. Search indexes folders through a separate service.

The candidate scopes alerts to the affected tab, ignores permission-only changes, and reattaches the watcher after atomic replacements. The host stops listening during its own writes, including Save As. Reload asks for confirmation. A failed notebook read leaves the alert available for retry.

**Remaining risk.** An alert alone cannot prevent overwriting another editor's changes. Another write can race a save, and a file removed and recreated later can outlive the original watch. Compare the last observed disk revision immediately before writing, offer Save a Copy, Reload and explicit Overwrite, and recover monitoring after delayed recreation. Test with two windows, a text editor, and an offline folder. Keep local drafts recoverable until the replacement parses successfully.

## App findings and acceptance checks

| App | Evidence and changes in this candidate | Next enhancement and how to verify it |
| --- | --- | --- |
| Lab | The two editors lacked line comments. The first generated heading stayed behind on rename. The folder-open shortcut reused an existing tab without reading disk. SQL normalization ran only on some exports. [Notebook editor](../src/components/notebook/NotebookApp.tsx) and [codec](../src/engine/notebook/ipynbCodec.ts) now share these behaviors across entry points. | Show the disk filename beside a renamed title and add Save a Copy. Open a Python and SQL notebook, rename it, save, reopen and run both cells. Preserve a custom heading, outputs and the original path. |
| PDF | [The engine](../src/engine/pdf/pdfEngine.ts) could substitute a black rectangle when rendering failed. It now rejects missing page renders and blocks annotation export with pending redactions. | Add a native export fixture with rotated pages, crop boxes, form fields and unique text. Reopen in a second viewer, inspect text extraction, annotations and metadata. Force one failed render in a multi-page operation. A failed attempt must produce no file. The current synthetic PNG test verifies the replacement path only. |
| Sheets | The fallback download in [App](../src/App.tsx) used CSV for TSV while the ribbon used tabs. Both now use [one formatter](../src/engine/spreadsheet/formats/csvCodec.ts). Delimited files hold computed values from one sheet. | Warn before saving a workbook with multiple sheets or formulas to CSV or TSV. Offer XLSX alongside active-sheet export. Verify quoted tabs, Unicode, formulas and a second sheet. |
| Canvas | [Excalidraw conversion](../src/engine/canvas/canvasCodec.ts) skipped images in both directions. It now embeds PNG, JPEG, GIF and WebP data, reuses identical images and rejects unavailable assets. | Verify in Excalidraw itself. Test repeated images, cropping, flips, rotation and bound captions. Offer a compatibility summary before export and a native .fcanvas copy when unsupported content is present. |
| Docs | [HTML review](../src/engine/document/formats/htmlCodec.ts) stores review comments in an embedded JSON block. The [DOCX codec](../src/engine/document/formats/docxCodec.ts) lacks an equivalent for those review records. | Prioritize a visible warning for unresolved comments, then Word comment import and export. Verify a repeated quote, author, anchor and resolved state after editing in Word. |
| Slides | [Refresh](../src/components/slides/SlidesApp.tsx) depends on linkedCanvasId. [PPTX](../src/engine/slides/formats/pptxCodec.ts) preserves visual content and notes but does not restore that workspace identifier. | Show which diagrams become snapshots on export. Add a relink action. Reopen a deck, reconnect one diagram, and verify refresh preserves its position, dimensions and speaker notes. |
| Photo | [The native window](../macos/FormaPhotoWindow.swift) protects the original image from direct export. Saving uses a separate panel and does not participate in the shared editor watcher. | Track the last saved .fphoto revision and distinguish Save Project from Export Image. Open one project in two windows and verify the second save offers a copy. Preserve source bytes and Develop settings. |
| Search | [The launcher](../macos/FormaSpotlight.swift) schedules lexical and hybrid passes at 60 and 220 ms. Both use the same query sequence. Missing hits become an empty list, and a late lexical result can replace a completed hybrid result. | Preserve useful lexical results if hybrid search fails. Distinguish unavailable search from zero matches. Test inverted completion order, a model failure, and a query change while both passes are running. |

## Suggested order

1. **Before wider use** — Verify PDF exports independently, protect saves from conflicting disk revisions and exercise reload in all six editors. Include large files, slow writes and deleted files.
2. **Next product improvement** — Add an export summary listing what the chosen format keeps or drops. Start with Sheets formulas, Docs comments and Slides links. Show only relevant warnings.
3. **Then connect the apps** — Make a linked Canvas diagram refresh reliably in both Docs and Slides. Use a single project to test creating, saving, reopening, refreshing and finding the exported work in Search.
4. **Measure startup** — The production office entry is about 1 MB minified. Record cold launch to editable content and first format-open times on the same Mac before changing bundle boundaries. Inspect the mixed static and dynamic PDF store imports. Verify Photo's two classic scripts load from a packaged app.

## First-pass verification checklist

- TypeScript, production web bundle and the complete Vitest suite passed. The final default run covered 126 tests in 28 files. An earlier concurrent run hit a timeout in the MCP creation test. Both the limited-worker rerun and the final default run passed.
- [Window watcher tests](../macos/tests/FileWatcherTests.swift) cover overlapping saves, permissions, consecutive replacements, direct writes and closing a watch. [Lab workspace test](../src/tests/externalEdit.test.tsx) uses a mocked disk bridge. Real Python kernel lifecycle checks passed.
- Before distribution, stage a fresh Mac build, verify signatures, open representative files from Finder, and exercise the cases above with disposable copies. Check permission-denied and cancelled saves. No release or public announcement is part of this review.

## Installed candidate, December 18

The final build based on `b275042` passed TypeScript, 129 tests in 29 files, production web compilation and the native installer. All eight installed app executables and the indexer matched their staged binaries and passed local signature verification.

The following single-run timings came from fresh WebKit processes reading the installed bundles with temporary files and isolated browser storage. Measurements begin at host construction. The editor check waits for a tab and an editor-specific control. They include polling and system load, and do not establish a performance improvement.

| Editor | Web workspace ready | First editor control |
| --- | ---: | ---: |
| Docs | 1.47 s | 1.68 s |
| Lab | 0.88 s | 0.95 s |
| Sheets | 0.87 s | 1.05 s |
| Slides | 0.69 s | 0.76 s |
| Canvas | 0.58 s | 0.65 s |
| PDF | 0.60 s | 0.75 s |

All six detected and reloaded external changes. Docs and Lab edited and saved disposable files. Lab also preserved disk changes after Cancel and refused an overwrite when the file changed again while the dialog was open. Photo opened the fixture in 1.10 s, rendered Develop and copied the PNG into a private clipboard without changing the source. Search registered its shortcut. The production watcher resumed scanning the configured folders. Isolated checks passed for indexing, watcher recovery and ten MCP tools.

Third-party Word and Excalidraw testing, an interactive two-window Photo conflict and a full cross-application project handoff remain manual checks. Current local signatures are ad hoc. Distribution signing and notarization were outside this installation.
