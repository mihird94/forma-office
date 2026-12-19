# Forma Office

[Visit the website](https://mihird94.github.io/forma-office/) · [Privacy and safety](https://mihird94.github.io/forma-office/privacy.html) · [User guides](docs/guides/README.md)

Eight free, open-source apps for writing, spreadsheets, presentations, PDFs, notebooks, diagrams, photos and local search. Work directly with files on your Apple Silicon Mac.

> **Do not install or run the 1.1.0 Mac preview.** Microsoft flagged the [public DMG on VirusTotal](https://www.virustotal.com/gui/file/16ddc15c6382128d7e2e70f314a5249865dbab19232c3424935fa9afed8320be) as `Trojan:Script/Wacatac.B!ml`. The detection is unresolved. Distribution through the website is paused. The apps are ad-hoc signed without Apple notarization. [Report concerns privately](SECURITY.md).

Forma is an AI-assisted hobby project by Mihir Deshpande. [Review scope and findings](docs/privacy-review.md).

<table align="center">
  <tr>
    <td align="center" width="96"><img src="docs/assets/icons/sheets.png" width="52" alt="Forma Sheets" /><br/><sub><b>Sheets</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/docs.png" width="52" alt="Forma Docs" /><br/><sub><b>Docs</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/slides.png" width="52" alt="Forma Slides" /><br/><sub><b>Slides</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/pdf.png" width="52" alt="Forma PDF" /><br/><sub><b>PDF</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/lab.png" width="52" alt="Forma Lab" /><br/><sub><b>Lab</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/canvas.png" width="52" alt="Forma Canvas" /><br/><sub><b>Canvas</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/photo.png" width="52" alt="Forma Photo" /><br/><sub><b>Photo</b></sub></td>
    <td align="center" width="96"><img src="docs/assets/icons/search.png" width="52" alt="Forma Search" /><br/><sub><b>Search</b></sub></td>
  </tr>
</table>

---

## How-To Guides

Start with the [Forma Office User Guide Index](docs/guides/README.md) or jump straight to a product manual:

- **[Forma Docs](docs/guides/forma-docs.md)** — `.docx`/`.odt`/`.md`, Live HTML Review Mode, KaTeX math, live Sheets/Canvas embeds, and **Align photos**
- **[Forma Sheets](docs/guides/forma-sheets.md)** — `.xlsx`/`.ods`/`.csv`, DAG formulas, `FILTER`/`UNIQUE`/`SORT` spills, pivots, and charts
- **[Forma Slides](docs/guides/forma-slides.md)** — `.pptx`/`.odp`, 16:9 stage editing, themes/layouts, Presenter Mode (`⌥⌘P`), and vector PDF export
- **[Forma PDF](docs/guides/forma-pdf.md)** — HTTP 206 streaming, Reading Mode (`⌘\`), AcroForms, annotations, true redactions, and diff compare
- **[Forma Lab](docs/guides/forma-lab.md)** — `.ipynb`/`.py`, Conda/venv kernels, reactive `# @slider` controls, AST cell DAG, plots & trace scrubber
- **[Forma Canvas](docs/guides/forma-canvas.md)** — `.fcanvas`/`.excalidraw`, sketchy/clean vectors, smart bound connectors, and Mermaid import
- **[Forma Photo](docs/guides/forma-photo.md)** — Compose (`⌘1`) & non-destructive Develop (`⌘2`), RAW/16-bit/HDR export, Vision masks, and compact `.fphoto` archives
- **[Forma Search & MCP](docs/guides/forma-search-and-mcp.md)** — `⌃Space` Spotlight launcher, EmbeddingGemma 2 + `jina-reranker`, watched folders, and the 10-tool MCP server

---

## Interface Preview

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/screenshots/forma-sheets.png"><img src="docs/assets/screenshots/forma-sheets.png" alt="Forma Sheets — SaaS Operating Model with DAG formulas and embedded chart" /></a>
      <br/><b>Forma Sheets</b> — Incremental DAG formula engine, cross-sheet refs, and live <code>.xlsx</code>-roundtripped charts.
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/screenshots/forma-docs.png"><img src="docs/assets/screenshots/forma-docs.png" alt="Forma Docs — Technical Spec with live outline and paginated layout" /></a>
      <br/><b>Forma Docs</b> — TipTap/ProseMirror rich editor with live KaTeX/LaTeX, outline navigation, and <code>.docx</code>/<code>.md</code> export.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="docs/assets/screenshots/forma-canvas.png"><img src="docs/assets/screenshots/forma-canvas.png" alt="Forma Canvas — Infinite SVG whiteboard with bound connectors" /></a>
      <br/><b>Forma Canvas</b> — Infinite SVG whiteboard with smart bound connectors, Mermaid import, and Excalidraw v2 compatibility.
    </td>
    <td width="50%" valign="top">
      <a href="docs/assets/screenshots/forma-lab.png"><img src="docs/assets/screenshots/forma-lab.png" alt="Forma Lab — Scaled Dot-Product Attention notebook with KaTeX math and reactive slider" /></a>
      <br/><b>Forma Lab</b> — Local Python 3 kernel with inline KaTeX math, reactive <code># @slider</code> controls, and AST cell DAG tracking.
    </td>
  </tr>
</table>

---

## Architecture

```mermaid
flowchart LR
  Apps["8 Native arm64 Apps (Swift / WKWebView + FastZip)"]
  Preview["Isolated HTML Sandbox (forma-preview:// + Spatial Pin Review)"]
  Search["Forma Search Launcher (⌃Space)"]
  Files["Watched Open Formats (.xlsx, .docx, .pptx, .pdf, .ipynb, .fcanvas, .html)"]
  Indexer["forma-indexer Daemon (FSEvents + Daily 02:00 Reconcile)"]
  Extract["Swift Markdownifier + Vision OCR + HTML Parser"]
  Store["Hybrid Local Index (SQLite FTS5 + int8/f32 Vectors + 256 MiB LRU vDSP_mmul)"]
  Embed["On-Demand llama-server (EmbeddingGemma 2, Unix Socket)"]
  Rerank["On-Demand llama-server (jina-reranker-v1-turbo-en, Unix Socket)"]
  Worker["Persistent forma-indexer serve Worker (NDJSON)"]
  MCP["10-Tool Stdio MCP Server (Claude Code, Cursor, Gemini CLI)"]

  Apps -->|"Read & write open files"| Files
  Apps <-->|"Isolated graphics & pins"| Preview
  Files -->|"FSEvents delta"| Indexer
  Indexer -->|"Structured Markdown, HTML & OCR"| Extract
  Extract -->|"768-dim text & image vectors"| Embed
  Extract -->|"FTS5 tokens + q8/f32 vectors"| Store
  Embed -->|"Embeddings"| Store
  Search -->|"Hybrid rank"| Store
  Search -.->|"Query embedding"| Embed
  Search -.->|"Top-candidate rerank"| Rerank
  MCP <-->|"Multiplexed NDJSON"| Worker
  Worker -->|"Semantic retrieval"| Store
  Worker -.->|"Query embedding"| Embed
  Worker -.->|"Cross-encoder rerank"| Rerank
  MCP -->|"Create & open files"| Files
```

---

## Applications

| App | Bundle ID | Formats | Highlights |
| :--- | :--- | :--- | :--- |
| **Forma Sheets** | `com.formaoffice.sheets` | `.xlsx`, `.ods`, `.csv`, `.tsv` | Virtualized grid, incremental DAG formula engine (`XLOOKUP`, `SUMIFS`/`COUNTIFS`, dynamic `FILTER`/`UNIQUE`/`SORT` spill, pivot tables), `fflate`/`FastZip` codecs, charts round-tripped in `.xlsx`, live table transfer to Docs/Slides, `⌘F` find |
| **Forma Docs** | `com.formaoffice.docs` | `.docx`, `.odt`, `.md`, `.html`, Print/PDF | TipTap/ProseMirror rich editor, **Live HTML Review Mode** (`forma-preview://` isolated WebKit sandbox for SVG/Canvas/WebGL/JS demos, spatial pin + quoted comments, "Copy for Agent", CDN opt-in, 1-click "Convert to Editable Doc"), live in-place Obsidian-style KaTeX/LaTeX (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`, `Σ` insert menu), Paperwhite/Sepia/Night themes, `[[wikilinks]]`, live linked Sheets tables & Canvas diagrams with 1-click refresh, Mermaid diagrams, `fflate`/`FastZip` ODT/DOCX codecs, outline & review comments |
| **Forma Slides** | `com.formaoffice.slides` | `.pptx`, `.odp`, 16:9 vector `.pdf` | 16:9 drag/resize/nudge stage, native editable tables, `fflate`/`FastZip` PPTX/ODP codecs, 6 themes & 5 layouts, live linked Canvas diagrams with 1-click refresh, speaker notes, full-screen presenter mode (`⌥⌘P`) |
| **Forma PDF** | `com.formaoffice.pdf` | ISO 32000 `.pdf` | Zero-copy HTTP 206 Range streaming for large books, continuous scroll, Reading Mode (`⌘\`) with Paperwhite/Sepia/Night themes, AcroForm fill, redactions, highlight/text/ink/note baking, page reorder/rotate/merge/extract, document diff compare |
| **Forma Lab** | `com.formaoffice.lab` | `.ipynb` (nbformat 4.5), `.py`, `.md` | Persistent zero-dependency local Python 3 kernel (`macos/forma_kernel.py`), auto conda/venv/Homebrew discovery, Open Folder (`⇧⌘O`), interactive DataFrames, SQL queries, matplotlib PNG capture, KaTeX math, reactive `# @slider` controls, AST cell DAG, `sys.settrace` step scrubber |
| **Forma Canvas** | `com.formaoffice.canvas` | `.fcanvas`, `.excalidraw`, `.svg`, `.png`, `.pdf` | Infinite SVG whiteboard, sketchy/clean styles, smart bound connectors, Mermaid flowchart import, Excalidraw v2 compatibility, live embed into Forma Docs & Slides |
| **Forma Photo** | `com.formaoffice.photo` | `.fphoto` (ZIP), RAW, `.heic`, raster, `.psd`, 16-bit TIFF/PNG, HDR HEIC | Dual **Compose** (`⌘1`) layered editor + non-destructive **Develop** (`⌘2`) engine with 1-click **Auto Enhance**, **Remove BG** & **Lift Subject**, **Spot Heal** (`⌥` source), **Folder Filmstrip & Culling** (`⇧⌘O`), Curves/LUTs/Detail/Vision Masks natively in 16-bit Display P3 / 10-bit HDR Core Image, and `Copy PNG` (`⌘⇧C`) into Docs/Slides |
| **Forma Search** | `com.formaoffice.search` | All indexed formats + images | Menu bar Spotlight-style floating launcher (**`⌃Space`** default + built-in preset picker & custom shortcut recorder), 3-stage SQLite FTS5 lexical + EmbeddingGemma 2 (`int8` `vDSP_mmul` scan + exact `float32` rescore) + `jina-reranker-v1-turbo-en` cross-encoder search (`AI XX%` badge & `+ Rerank` footer), kind filter pills (`All`, `Docs`, `Sheets`, `Slides`, `PDF`, `Lab`, `Canvas`, `Images`), `↵` open in Forma (PDF page matches jump directly to the indexed page) / `⌘↵` reveal in Finder |

---

## Align photos in Forma Docs

Open a travelogue or another illustrated document in the Mac app. Choose **Align photos** beside the image button and select the pictures. The local EmbeddingGemma 2 vision model matches image content to the document’s headings and text. Review the placements, move photos to a different section, or leave them out. **Insert photos** embeds the approved pictures as document-sized JPEGs in one undoable edit. The original photo files stay on disk.

## Forma Photo

Open **Forma Photo** from the browser Start Hub or build its standalone Mac app with `npm run build:photo` and launch `macos/build/Forma Photo.app`. The full suite installer includes Photo. In Cairn Clips, select an image and click **Edit in Forma** to open it in its own window.

Use **Save project** (`⌘S`) to keep editable text, shapes, brush strokes, Develop recipes, filters, and preserved original bytes in a compact ZIP **`.fphoto`** archive (older JSON `.fphoto` files still open cleanly). **Copy PNG** (`⌘⇧C`) copies the visible composition at document resolution for pasting directly into Forma Docs or Forma Slides. Use **Compose** (`⌘1`) and the Layer menu for ordering, opacity, merging and composition modes. The editor ships with a local copy of [miniPaint](https://github.com/viliusle/miniPaint).

PSD interchange supports raster layers, offsets, opacity, visibility and common blend modes. Files with unsupported structures, including groups, adjustments or masks, open using the embedded merged preview when available. PSD export renders each Forma layer to pixels. Keep the `.fphoto` project for later text and shape edits.

Use **Develop** (`⌘2`) for photo corrections, **Auto Enhance**, 1-click **Remove BG** / **Lift Subject**, non-destructive **Spot Heal**, grading (Curves, HSL, Color Wheels, `.cube` LUTs), presets, perspective and crop, on-device **Apple Vision** masks (Subject, Person, Faces), and **Folder Filmstrip & Culling** (`⇧⌘O` with `P`/`X`/`U` flags, **Sync → Kept**, and `.forma-cull.json`). Hold `\` for an instant Before peek, drag across the canvas in **Split** mode, double-click any slider to reset it, press `⌘B` to toggle sidebars, and save editable settings to the project or a [portable recipe](docs/forma-photo-recipe.md). On Mac, **RAW, optics and metadata** develops the preserved original in half-float linear Display P3 with Brown-Conrady lens distortion and adds 16-bit TIFF/PNG and 10-bit HLG HDR HEIC export running Light, Color, Curves, `.cube` LUTs, Detail, Selective Masks, and Crop natively on Metal GPU (with GPS location stripped by default). See the [Forma Photo How-To](docs/guides/forma-photo.md) and [photographic editing roadmap](docs/forma-photo-roadmap.md) for details.

---

## Self-Contained Multimodal Search & Background Indexer

Forma's semantic search runs **100% locally with zero Ollama and zero Python dependencies for indexing**:

```mermaid
flowchart LR
  Query["User or MCP Query"]
  FTS["SQLite FTS5 BM25"]
  QVec["EmbeddingGemma 2 Query Vector"]
  VDSP["Accelerate vDSP_mmul Scan (int8 Matrix Cache)"]
  F32["Top-160 Exact float32 Rescore (vDSP_dotpr)"]
  Fusion["Hybrid Lexical + Vector Fusion"]
  Cross["jina-reranker-v1-turbo-en (0.65 sigmoid + 0.35 hybrid, skips visual chunks)"]
  Hits["Ranked Hits (matchType: reranked / hybrid)"]

  Query --> FTS
  Query --> QVec
  QVec --> VDSP
  VDSP --> F32
  FTS --> Fusion
  F32 --> Fusion
  Fusion --> Cross
  Cross --> Hits
```

- **Zero-Idle-RAM Runtime:** Runs both **EmbeddingGemma 2 (Text + Vision)** and **`jina-reranker-v1-turbo-en`** (`41.7 MB` Q8_0 GGUF) on demand via isolated `llama-server` processes in `~/Library/Application Support/FormaOffice/{bin,models}` over owner-only Unix sockets (`/private/tmp/forma-embed-<uid>/` and `/private/tmp/forma-rerank-<uid>/`), shutting both down cleanly on idle or exit.
- **Native macOS Daemons (`launchd`):**
  - `com.formaoffice.indexer`: FSEvents background watcher (`forma-indexer watch`) reacting cleanly to file edits/deletes/moves across watched folders.
  - `com.formaoffice.indexer-reconcile`: Scheduled daily catch-up reconcile at **02:00** local time.
- **Native Swift Pre-Index Markdownifier (`FormaDocExtractors.swift`):** Emits structured Markdown headings (`#`–`######`), bullet lists, and pipe tables for `.docx`/`.odt`; Markdown pipe tables for `.xlsx`/`.ods`; Markdown for `.html`/`.htm`; and automatically runs Apple Vision OCR (up to 8 pages) on sparse or scanned `.pdf` files (`< 25` non-whitespace chars/page), alongside PDF page JPEG renders (up to 8 pages via PDFKit), inline Doc/Slide images, Canvas images, and Lab matplotlib PNGs.
- **HTML indexing:** A static, tolerant HTML parser extracts the page title, text structure, image references and alt text, SVG descriptions, and saved review comments. Embedded data-URL images can enter the visual index. It does not execute JavaScript, fetch linked images, or interpret dynamically rendered charts. HTML extraction reads up to the first 512 KiB of the file.
- **Hybrid Ranking, Quantized Vector Cache & Cross-Encoder Reranking:** SQLite schema v3 stores both exact `float32` vectors and `int8` quantized (`embedding_q8`) vectors; a budgeted in-memory LRU `[Float]` matrix cache (256 MiB cap in `FormaVectorCacheBudget.swift`, single-flight miss coalescing, invalidated via `PRAGMA data_version` + local write generation) scores all chunks in a single Accelerate `vDSP_mmul` pass, rescores top-160 candidates with exact `float32` `vDSP_dotpr`, fuses with FTS5 BM25, and applies `jina-reranker-v1-turbo-en` (`0.65 * sigmoid(logit) + 0.35 * hybridScore`, keeping `[Visual · ...]` chunks out of text-only reranking).
- **Hub Management:** Manage watched roots (default: `~/Documents`, `~/Desktop`, `~/Downloads`) and trigger syncs from **Indexed Folders** in the Forma Start Hub or `⌘K`.

---

## Agent MCP Server (`mcp/forma-mcp`)

Forma ships a stdio MCP server exposing **10 tools** over the shared local index and native document engines (`Claude Code`, `Cursor`, `Gemini CLI`, and any stdio MCP client):

- **Search & Read:** `forma_search`, `forma_read` (supports Vision OCR via `ocr: true`), `forma_status`, `forma_index`, `forma_folders`, `forma_open`
- **Declarative File Creation:**
  - `forma_create_canvas` — Mermaid flowcharts or starter templates → `.fcanvas` / `.excalidraw`
  - `forma_create_sheet` — multi-sheet workbooks with styled headers and live Excel formulas (`=...`) → `.xlsx` / `.csv`
  - `forma_create_slides` — themed 16:9 decks with bullets & speaker notes → `.pptx`
  - `forma_create_doc` — Markdown (headings, lists, code blocks, pipe tables) → `.docx` / `.md`

Register with Claude Code in one command from the repository root:

```bash
claude mcp add --transport stdio forma -- node "$PWD/mcp/forma-mcp/index.mjs"
```

See [mcp/forma-mcp/README.md](mcp/forma-mcp/README.md) for JSON client configs, security details, and tool schemas.

---

## Security & Privacy

- **Local-first:** Editors retain local workspace data and can index edits automatically. Notebook code, approved HTML resources, optional downloads and third-party AI clients can use the network. See the [privacy review](docs/privacy-review.md).
- **Hardened IPC:** Embedded `llama-server` instances bind strictly to private owner-only Unix-domain sockets (`/private/tmp/forma-embed-<uid>/<slot>.sock` and `/private/tmp/forma-rerank-<uid>/<slot>.sock`, kept short for macOS `sun_path` limits).
- **Publisher SHA-256 Verification:** `npm run setup:embed` fetches over strict HTTPS (`--proto '=https' --proto-redir '=https'`) and verifies exact SHA-256 checksums on all three GGUF artifacts (`embeddinggemma-2-Q8_0.gguf`, `mmproj-embeddinggemma-2-Q8_0.gguf`, and `jina-reranker-v1-turbo-en-Q8_0.gguf`) before installing.
- **Watched-Folder & HTML Boundaries:** Both `FormaFileGrants` (native host) and `mcp/forma-mcp` enforce canonical `realpath` watched-folder scoping and reject hidden paths/symlinks; TipTap document HTML is sanitized with `DOMPurify` under a strict CSP, and interactive `.html` review previews run inside a separate `forma-preview://` origin (`sandbox="allow-scripts"`, no `allow-same-origin`, independent HTTP CSP, blocked from `webkit.messageHandlers`).

---

## Requirements & Quick Start

- **Platform:** Apple Silicon Mac (`arm64`), macOS 13.0+
- **Build Tools:** Xcode 26 or newer with macOS 26 SDK (`swiftc`, `clang`, `codesign`), Node.js 20+ (`npm`)
- **Optional (for local multimodal AI embeddings):** `brew install llama.cpp` (only needed to stage `llama-server` via `npm run setup:embed`; all 7 apps and fast FTS5 lexical search work out of the box without it)

```bash
# 1. Install JS dependencies
npm ci

# 2. (Optional, recommended) Stage self-contained llama-server + EmbeddingGemma 2 & jina-reranker models (~867 MB)
npm run setup:embed

# 3. Build web bundle, compile arm64 Swift apps & forma-indexer, ad-hoc sign & install to /Applications/
npm run build:mac

# 4. Install background FSEvents indexer & daily 02:00 reconcile LaunchAgents
npm run mac:install-indexer

# 5. Install & start Forma Search menu bar launcher (press ⌃Space from anywhere)
npm run mac:install-search

# 6. (Optional) Register Forma apps as macOS file handlers
npm run mac:set-defaults
```

For web-only local development (`http://localhost:5173`):

```bash
npm run dev
```

*(Note: Apps built from source are ad-hoc signed locally (`codesign --sign -`). If you later distribute `.dmg`/`.app` archives to other Macs without building locally, Apple Developer ID signing and notarization will be needed.)*

---

## Verification & Tests

```bash
npx tsc -b                          # Strict TypeScript check
npm test -- --run                   # Vitest unit & format round-trip suite (27 suites / 120 tests)
node scripts/verify-indexer.mjs     # E2E indexer, OCR/vision retrieval, and 10-tool MCP verification
node scripts/verify-index-watcher.mjs # E2E FSEvents watcher & LaunchAgent resilience tests
node scripts/verify-lab-kernel.mjs  # Native Swift Python kernel lifecycle & interrupt tests
node scripts/verify-web-assets.mjs  # Open-window asset stability across app updates
node scripts/benchmark-forma-mcp.mjs # Live persistent MCP worker latency & cache reuse check
```

---

## Project Layout

- `src/` — React 18, TypeScript, Vite 6 frontend, document/sheet/slide/PDF/notebook/canvas codecs (`fflate`-powered `src/utils/fastZip.ts`), `HtmlReviewWorkspace.tsx`, TipTap extensions (`liveLatex.ts`), and IndexedDB storage (`src/storage/`)
- `macos/` — Native arm64 Cocoa/`WKWebView` app host & `forma-preview://` handler (`FormaHost.swift`) with a per-process web-asset snapshot (`FormaWebAssetSnapshot.swift`) that keeps open windows consistent across app updates; Carbon/AppKit Spotlight launcher (`FormaSpotlight.swift`), persistent/CLI background indexer (`FormaIndexerCLI.swift`, `FormaIndexWatch.swift`), pre-index Swift Markdownifier, Vision OCR & static HTML parser (`FormaDocExtractors.swift`, `FormaHTMLExtractor.swift`), multimodal index, vector LRU cache budget & Unix-socket bridge (`FormaSemanticIndex.swift`, `FormaVectorCacheBudget.swift`, `FormaSocketHTTP.c`), Python kernel (`forma_kernel.py`), and app icon generator (`GenerateIcons.swift`)
- `mcp/forma-mcp/` — 10-tool stdio MCP server (`index.mjs`), persistent NDJSON worker client (`indexerWorker.mjs`), and declarative `.fcanvas`/`.xlsx`/`.pptx`/`.docx` creators
- `scripts/` — macOS app builder/installer (`build-macos-apps.sh`), model stager (`setup-embedded-models.sh`), LaunchAgent installers, and E2E verification harnesses
- `docs/assets/` — Native macOS app icons and interface screenshots referenced in this README
