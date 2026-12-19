# How to Use Forma Search & the MCP Server

Forma includes a zero-cloud, zero-Ollama local multimodal search engine (**EmbeddingGemma 2 Text + Vision** + **`jina-reranker-v1-turbo-en`** cross-encoder + SQLite FTS5) exposed in three ways:

1. **Forma Search (`⌃Space`)** — Menu bar Spotlight launcher across your whole Mac.
2. **Command Palette (`⌘K`)** — Inside every Forma app.
3. **Forma MCP (`mcp/forma-mcp`)** — Stdio server for Claude Code, Cursor, Gemini CLI, and other MCP clients.

---

## Setting Up Local Multimodal Search

From the repository root:

```bash
# Optional (~867 MB): downloads & SHA-256 verifies EmbeddingGemma 2 + jina-reranker
# Requires `brew install llama.cpp` for llama-server
npm run setup:embed

# Compile apps + forma-indexer binary
npm run build:mac

# Install FSEvents live file watcher + daily 02:00 reconcile LaunchAgents
npm run mac:install-indexer

# Start the Forma Search menu bar launcher
npm run mac:install-search
```

* Both `llama-server` processes run only on demand over owner-only Unix sockets and shut down cleanly when idle — consuming **0 RAM at rest**.
* Even without `npm run setup:embed`, fast **SQLite FTS5** lexical search works immediately.

---

## Using Forma Search (`⌃Space`)

1. Press **`⌃Space`** anywhere on macOS (customize the hotkey or pick a preset from the menu bar settings if needed).
2. Type a natural-language query, concept, or filename.
3. Narrow results using the kind pills: **`All`**, **`Docs`**, **`Sheets`**, **`Slides`**, **`PDF`**, **`Lab`**, **`Canvas`**, **`Images`**.
4. Open results fast:
   * Press **`↵`** to open the match in its native Forma app (**PDF matches jump directly to the matching page**, including scanned pages indexed with Apple Vision OCR).
   * Press **`⌘↵`** to reveal the file in Finder.
5. Manage **Watched Folders** (defaults: `~/Documents`, `~/Desktop`, `~/Downloads`) and trigger **Sync Now** from the Forma Start Hub or `⌘K`.

---

## Connecting AI Coding Assistants (`mcp/forma-mcp`)

Forma's 10-tool stdio MCP server lets local AI assistants search, read, OCR, open, and create real files inside your watched folders.

### Register with Claude Code
```bash
claude mcp add --transport stdio forma -- node "$PWD/mcp/forma-mcp/index.mjs"
```

### Register with Cursor / Gemini CLI / JSON Config
```json
{
  "mcpServers": {
    "forma": {
      "command": "node",
      "args": ["/absolute/path/to/office/mcp/forma-mcp/index.mjs"]
    }
  }
}
```

### Available MCP Tools (10)

| Tool | What It Does |
| :--- | :--- |
| `forma_search` | Hybrid FTS5 + EmbeddingGemma 2 (`int8` + `float32` rescore) + `jina-reranker` cross-encoder search (`reranked` / `hybrid`). |
| `forma_read` | Reads indexed or watched files as clean Markdown (`.docx`, `.odt`, `.xlsx`, `.ods`, `.html`). Automatically runs Vision OCR on sparse PDFs (`ocr: true` forces OCR up to 60 pages). |
| `forma_index` | Syncs watched folders or indexes a specific file/subfolder (`force: true` reindexes unchanged files). |
| `forma_status` | Shows index counts, watched roots, active embedding model, and `rerankerReady` status. |
| `forma_folders` | Lists watched folders. |
| `forma_open` | Opens a watched file in its corresponding Forma Mac app. |
| `forma_create_doc` | Writes `.docx` or `.md` from Markdown (headings, lists, code blocks, pipe tables). |
| `forma_create_sheet` | Writes styled `.xlsx` or `.csv` with real `=...` Excel formulas. |
| `forma_create_slides` | Writes 16:9 `.pptx` decks (`light`, `dark`, or `ocean` themes, bullets & speaker notes). |
| `forma_create_canvas` | Writes `.fcanvas` / `.excalidraw` diagrams from Mermaid flowcharts or starter templates (`architecture`, `mindmap`, `kanban`, `blank`). |

*(All MCP file operations enforce canonical `realpath` watched-folder scoping and reject hidden paths or symlink escapes. See [mcp/forma-mcp/README.md](../../mcp/forma-mcp/README.md) for advanced env flags.)*

## Search results

The launcher shows keyword matches while the hybrid search finishes. If the hybrid pass fails, useful keyword matches stay on screen. If the backend reports a failure and no keyword results are available, the launcher shows **Search unavailable**. An empty successful search reports no matches.
