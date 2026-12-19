# How to Use Forma Lab

Forma Lab is a local-first Python computational notebook app supporting Jupyter `.ipynb` (nbformat 4.5), `.py`, and `.md` notebooks backed by a persistent local Python 3 kernel (`macos/forma_kernel.py`).

---

## Opening Folders & Selecting a Python Kernel

* **Supported formats:** Open and save `.ipynb`, `.py`, and `.md`.
* **Open Folder (`⇧⌘O`):** Browse project folders, datasets, and notebooks directly in the built-in folder explorer. Press **`⌘B`** or **`⌘\`** to hide/unhide the left sidebar.
* **Auto kernel discovery:** Forma Lab automatically discovers Python interpreters from **Conda**, project **`.venv` / `venv`**, and **Homebrew** (`python3`). Switch kernels cleanly from the kernel selector in the header.

---

## Running Cells, Interrupting & AST Dependency DAG

* **Toggle comments** with `⌘/` or `Ctrl+/` on the current line or selection. Lab uses `#` in Python and `--` in SQL.
* **Rename** by double-clicking a tab. The first Markdown heading follows the rename when it exactly matches the old title. Saving the notebook stores the new title in its metadata. The filename in Finder stays the same.
* **Reload from Disk** reads the changed notebook into the current tab. Save a separate copy first if you want to keep local edits.
* **Run cell / Run All:** Execute code cells iteratively or run the entire notebook sequentially.
* **Reliable Interrupts:** Stop runaway loops cleanly via the Interrupt control; if a cell fails or is interrupted during **Run All**, remaining cells halt automatically so downstream state stays safe.
* **AST Cell DAG:** Forma Lab parses Python AST symbols to track upstream/downstream variable dependencies across cells.

---

## Interactive Outputs: Sliders, DataFrames, SQL, Plots & Trace Scrubber

* **Reactive `# @slider` controls:** Add a parameter comment like `# @slider` on numeric assignments to render an instant interactive slider that re-runs dependent cells as you adjust it.
* **Rich Outputs:**
  * Scrollable, structured **DataFrame** tables (`pandas` / tabular outputs).
  * Inline **SQL query** cells/results.
  * Crisp **matplotlib** PNG plots (automatically indexed into Forma Search visual search!).
  * **KaTeX math** inside Markdown cells.
* **Step Execution Scrubber (`sys.settrace`):** Step forward and backward through executed lines and variable states inside a cell to debug algorithms visually.

## Disk versions

The status bar shows the disk filename. Use **Export → Save a Copy** for a separate notebook. When the saved version has changed or cannot be verified, saving offers **Overwrite**, **Reload from Disk**, **Save a Copy** and **Cancel**. Cancel preserves the local tab and the disk file. Reload replaces local edits after confirmation.
