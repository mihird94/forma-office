# How to Use Forma Docs

Forma Docs is a distraction-free, local-first rich document editor supporting `.docx`, `.odt`, `.md`, and `.html`, plus print/PDF export, live LaTeX math, linked Canvas diagrams and Sheets tables, Live HTML Review Mode, and vision-matched photo alignment.

---

## Opening, Creating & Exporting

* **Supported formats:** `.docx` (OOXML), `.odt` (OpenDocument), `.md` (Markdown), and `.html`.
* **New or open:** Launch **Forma Docs**, pick a file from the Start Hub (`⌘O`), or double-click any associated file in Finder.
* **Saving & exporting:**
  * Press **`⌘S`** to save back to `.docx`, `.odt`, or `.md` cleanly via Forma's `fflate`/`FastZip` native codecs.
  * Export formatted pages to **PDF** via Print / Export PDF.
* **Images are embedded cleanly** and sanitized on import (`DOMPurify` + strict CSP).

---

## Writing with Math, Wikilinks & Themes

* **Obsidian-style Live KaTeX / LaTeX:**
  * Inline math: type `$E = mc^2$` or `\( ... \)`.
  * Display blocks: type `$$ ... $$` or `\[ ... \]`.
  * Click the **`Σ`** insert menu in the ribbon for quick math templates and symbols.
* **Reading themes:** Switch between **Paperwhite**, **Sepia**, and **Night** themes for comfortable long-form reading or review.
* **Navigation & sidebar:**
  * Press **`⌘B`** (when no text is highlighted) or **`⌘\`** to hide/unhide the left Outline & Folder sidebar. *(Highlighting text and pressing `⌘B` still toggles **Bold**.)*
  * Open the **Outline** sidebar to jump across headings.
  * Add inline review comments and use `[[wikilinks]]` to reference related notes inside your workspace.

---

## Live Linked Sheets & Canvas Embeds

* Paste or insert live **Forma Sheets** tables and **Forma Canvas** diagrams straight into a document.
* When the upstream spreadsheet or diagram changes, click the **1-click Refresh** control on the embedded block to pull updated numbers or SVG geometry without manual re-exporting.

---

## Align Photos in Forma Docs

For illustrated reports, lab notes, or travelogues:

1. Open your document in the native **Forma Docs** Mac app.
2. Click **Align photos** next to the image button in the toolbar/ribbon.
3. Choose the folder or image files you want to place.
4. Forma runs local **EmbeddingGemma 2** vision embeddings to score and pair each photo with your document headings and paragraphs.
5. Review the suggested placements — move any photo to a different section, reorder, or uncheck photos you want to skip.
6. Click **Insert photos** to embed the approved images as document-sized JPEGs in a single undoable edit (`⌘Z` reverts all insertions at once). Your original image files on disk remain untouched.

---

## Live HTML Review Mode

Opening an `.html` file in Forma Docs launches an isolated **Live HTML Review** workspace backed by the separate `forma-preview://` origin (`sandbox="allow-scripts"`, blocked from native file/host bridges):

1. **Interactive preview:** Inspect SVG graphics, Canvas animations, WebGL scenes, and interactive JavaScript visualizations safely. (External CDNs require explicit opt-in per session.)
2. **Spatial pin & text comments:** Drop spatial review pins directly on rendered elements or highlight quoted passages to attach feedback.
3. **Copy for Agent:** Export all spatial pins, coordinates, and comments in one structured block to paste straight back to your coding agent (Claude Code, Codex, Gemini CLI, etc.).
4. **Convert to Editable Doc:** Click **Convert to Editable Doc** to extract static text, headings, tables, and structure into an editable Forma Docs document.

> Note: Saving review pins writes cleanly inside `.html` so the background indexer can surface your review comments in Forma Search and `forma_search`.

## Reviewing a Word document

When you save a DOCX with unresolved comments, Forma shows the count before writing. Text comments keep the author, quoted range and resolution state. A missing quote becomes a point comment. Visual pins lose their coordinates in Word. Use the original HTML review file to keep pin positions.

A linked Canvas diagram travels as an image in DOCX. Reopen it in the same Forma workspace and use **Refresh Canvas** to retrieve the latest board. Other editors can display the image without access to your workspace.
