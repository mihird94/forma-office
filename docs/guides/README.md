# Forma Office User Guides

Forma Office is a local-first productivity, scientific notebook, whiteboard, photo editing, and semantic search suite compiled into **eight native macOS (`arm64`) apps** plus a background multimodal indexer and stdio MCP server.

Forma stores workspace data locally. Optional services, notebook code and approved online resources can use the network. Check the [current safety notice](https://mihird94.github.io/forma-office/privacy.html) before testing.

---

## Product Guides

| App / System | Purpose | Formats | Guide |
| :--- | :--- | :--- | :--- |
| **Forma Docs** | Rich word processing, math, HTML review & smart photo layout | `.docx`, `.odt`, `.md`, `.html`, PDF | [Forma Docs How-To](forma-docs.md) |
| **Forma Sheets** | Virtualized spreadsheets with live DAG formulas, pivots & charts | `.xlsx`, `.ods`, `.csv`, `.tsv` | [Forma Sheets How-To](forma-sheets.md) |
| **Forma Slides** | 16:9 presentations with themes, speaker notes & presenter mode | `.pptx`, `.odp`, vector `.pdf` | [Forma Slides How-To](forma-slides.md) |
| **Forma PDF** | Streaming PDF reader, AcroForm filler, annotator, redactor & diff | `.pdf` | [Forma PDF How-To](forma-pdf.md) |
| **Forma Lab** | Local Python 3 notebooks with sliders, SQL, plots & execution scrubber | `.ipynb`, `.py`, `.md` | [Forma Lab How-To](forma-lab.md) |
| **Forma Canvas** | Infinite SVG whiteboard with smart connectors & Mermaid import | `.fcanvas`, `.excalidraw`, `.svg`, `.png`, `.pdf` | [Forma Canvas How-To](forma-canvas.md) |
| **Forma Photo** | Non-destructive RAW/HEIC/SDR photo develop & layered Compose editor | `.fphoto`, RAW, `.heic`, `.png`, `.psd`, 16-bit TIFF/PNG, HDR HEIC | [Forma Photo How-To](forma-photo.md) |
| **Forma Search & MCP** | `⌃Space` Spotlight search, vision/OCR index, & AI coding assistant bridge | All indexed docs & images | [Forma Search & MCP How-To](forma-search-and-mcp.md) |

---

## First-Time Mac Setup

From the repository root:

```bash
# 1. Install JS dependencies
npm ci

# 2. (Optional, recommended) Stage local EmbeddingGemma 2 + jina-reranker models (~867 MB)
npm run setup:embed

# 3. Build web bundles, compile all 8 arm64 apps & forma-indexer, ad-hoc sign, and install to /Applications
npm run build:mac

# 4. Install background FSEvents indexer & daily 02:00 reconcile LaunchAgents
npm run mac:install-indexer

# 5. Start the Forma Search menu bar launcher (press ⌃Space anywhere)
npm run mac:install-search

# 6. (Optional) Register Forma apps as default handlers for Office/PDF/Canvas/Notebook files
npm run mac:set-defaults
```

For quick browser development (`http://localhost:5173`):

```bash
npm run dev
```

To build only **Forma Photo** into `macos/build/Forma Photo.app`:

```bash
npm run build:photo
```

---

## Cross-App Workflows

1. **Sheets → Docs / Slides**: Copy a live table range from Forma Sheets and paste/embed it into Forma Docs or Forma Slides with one-click refresh.
2. **Canvas → Docs / Slides**: Embed a live diagram from Forma Canvas into Docs or Slides and refresh when the diagram changes.
3. **Photo → Docs / Slides**: Edit or mask a photo in Forma Photo, click **Copy PNG** (`⌘⇧C`), and paste directly into Forma Docs or Forma Slides.
4. **Vision-Guided Photo Layout in Docs**: In Forma Docs, click **Align photos** to match pictures on disk to document headings and sections using local EmbeddingGemma 2 vision embeddings, review placements, and insert them in one undoable edit.
5. **Global Jump with Forma Search**: Press `⌃Space` anywhere on macOS to search text, spreadsheets, slides, notebooks, scanned PDFs, and images — hit `↵` to open in the matching Forma app (PDF matches jump straight to the matching page) or `⌘↵` to reveal in Finder.
6. **AI Assistant Creation via MCP**: Connect Claude Code, Cursor, or Gemini CLI to `mcp/forma-mcp` so your AI assistant can search your local library, run OCR on PDFs, and generate real `.docx`, `.xlsx`, `.pptx`, or `.fcanvas` files directly inside your watched folders.

---

## Core Keyboard Shortcuts Across the Suite

| Shortcut | Action | Where |
| :--- | :--- | :--- |
| `⌃Space` | Toggle Forma Search Spotlight launcher | Anywhere on macOS |
| `⌘K` | Open Command Palette & Semantic Search | Office Start Hub & Apps |
| `⌘O` / `⌘S` | Open / Save current file | All Apps |
| `⌘F` | Find in sheet / document | Sheets, Docs, PDF |
| `⌘B` | Toggle left sidebar (bolds when text selected in Docs; Bold in Sheets) | Docs, Lab, PDF, Slides, Hub, Photo |
| `⌘\` | Toggle Reading Mode (PDF) / Left Sidebar (Docs, Lab, Slides, Hub) | Docs, Lab, PDF, Slides, Hub |
| `⌥⌘P` | Full-screen Presenter Mode | Slides |
| `⇧⌘O` | Open folder workspace (Lab) / Folder filmstrip & culling (Photo) | Lab, Photo |
| `⌘1` / `⌘2` | Switch Compose / Develop workspaces | Forma Photo |
| `\` (hold) | Peek original photo before edits (Develop) | Forma Photo |
| `←` / `→`, `P` / `X` / `U` | Step photos & flag Keep / Reject / Clear in Folder Filmstrip | Forma Photo |
| `⌘⇧E` / `⌘⇧C` | Export PNG / Copy PNG | Forma Photo |
