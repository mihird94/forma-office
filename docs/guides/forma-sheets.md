# How to Use Forma Sheets

Forma Sheets is a virtualized native spreadsheet editor for `.xlsx`, `.ods`, `.csv`, and `.tsv` files featuring an incremental DAG formula engine, dynamic arrays, pivot tables, and embedded charts that round-trip cleanly with Microsoft Excel.

---

## Opening, Editing & Saving

* **Formats:** Open and save `.xlsx`, `.ods`, `.csv`, and `.tsv` via `⌘O` / `⌘S` or Finder.
* **Virtualized grid:** Smooth scrolling over large multi-sheet workbooks without sluggish DOM overhead.
* **Find:** Press **`⌘F`** to search cell values and formulas across the active sheet.

---

## Formulas & Dynamic Arrays

Forma Sheets computes dependencies through an **incremental Directed Acyclic Graph (DAG)** engine — editing an upstream cell recalculates only affected downstream cells, including cross-sheet references (`'Assumptions'!B4`).

* **Standard & lookup formulas:** Full support for arithmetic, financial, date, logic (`IF`, `IFS`, `AND`, `OR`), aggregation (`SUMIFS`, `COUNTIFS`, `AVERAGEIFS`), and modern lookups (`XLOOKUP`, `INDEX`/`MATCH`, `VLOOKUP`).
* **Dynamic array spill formulas:** Write `FILTER`, `UNIQUE`, or `SORT` once in a top-left cell and results automatically spill into neighboring cells with spill-conflict protection.

---

## Charts & Pivot Tables

* **Embedded Charts:** Create bar, column, line, area, and pie charts directly from selected data ranges. Charts serialize into native DrawingML/chart XML inside `.xlsx`, so edits round-trip cleanly back and forth with Excel.
* **Pivot Tables:** Summarize transaction tables by rows, columns, values, and aggregations without writing complex formulas manually.

---

## Sharing Live Tables with Docs & Slides

1. Select a cell range or named summary table in **Forma Sheets**.
2. Copy/export the live table block into **Forma Docs** or **Forma Slides**.
3. When source figures update in Sheets, refresh the embedded table in Docs or Slides in one click instead of taking screenshots.

---

## Creating Spreadsheets from AI Assistants (MCP)

When connected to `mcp/forma-mcp`, agents can generate styled multi-sheet `.xlsx` or `.csv` files directly into your watched folders via `forma_create_sheet`, including real `=...` formulas and auto-sized columns, then open them immediately in **Forma Sheets**.

## Choosing a format

For CSV and TSV, Forma exports the active sheet and writes formula results as values. When you have formulas or multiple sheets, choose **Save XLSX** to keep them. Cancel returns to the workbook without writing a file.
