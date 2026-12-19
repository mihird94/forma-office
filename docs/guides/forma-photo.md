# How to Use Forma Photo

Forma Photo combines two tightly integrated workspaces inside one isolated macOS app:

* **Develop (`⌘2`)** — Non-destructive photographic editing with Light, Color, Curves, Color Wheels, HSL, 3D `.cube` LUTs, Detail, Crop/Perspective, on-device Apple Vision masks, presets/recipes, and native macOS Metal **Core Image RAW / 16-bit Display P3 / 10-bit HDR HEIC** output.
* **Compose (`⌘1`)** — Layered pixel and vector editing (brush, text, arrows, clone, selections, blend modes, crop, filters, and `.psd` interchange).

Original source files on disk are **never modified** — edits and preserved camera originals stay cleanly inside self-contained compressed **`.fphoto`** ZIP projects.

---

## Opening Photos, Camera RAW, HEIC, PSD & Projects

* **Supported inputs:**
  * Standard photos: `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.bmp`, `.tiff`
  * Apple formats: `.heic`, `.heif` (kept compressed until edited)
  * **21 Camera RAW formats** (on Mac): `.dng` (including Apple ProRAW), `.cr2`, `.cr3`, `.nef`, `.nrw`, `.arw`, `.raf`, `.rw2`, `.orf`, `.pef`, `.srw`, etc.
  * **`.fphoto`** editable projects (both modern ZIP archives and legacy JSON `.fphoto` files) and **`.psd`** Photoshop files (opens editable raster layers when supported, or safely falls back to the embedded compatibility preview for adjustment/group layers)
* **How to open:** Click **Open…** (`⌘O`), drag and drop a file onto the window, double-click in Finder, or click **Edit in Forma** in Cairn Clips.

---

## Quick Start in Develop (`⌘2`)

1. Switch to **Develop** (`⌘2`) — or click **Develop** in the top bar. (Camera RAW photos open the **RAW, optics and metadata** section automatically.)
2. Click **Auto Enhance** at the top of the inspector for an instant balanced tone, contrast, and color starting point, or use **Remove BG** / **Lift Subject** for one-click Apple Vision cutouts.
3. **Reset any slider:** Double-click a slider thumb or its label (or click its **Reset** button) to snap that adjustment back to zero. Press **`⌘B`** to collapse/expand the inspector or tool sidebar.
4. **Compare Before & After:**
   * Hold **`\`** anywhere in Develop (outside text inputs) for an instant Before peek.
   * Click **Split** and drag directly left/right across the canvas to move the before/after wipe line.
   * Toggle **Clipping** to highlight pure crushed shadows or blown highlights.

---

## Develop Adjustments & Selective Masks

* **Light & Color:** Exposure (in EV), Contrast, Highlights, Shadows, Whites, Blacks, Brightness, Brilliance, Temperature, Tint, **Auto white balance**, **Sample neutral** eyedropper, Vibrance, and Saturation.
* **Grading:** Master + RGB **Tone Curves**, **HSL Color Mixer** (8 hue bands), 3-way **Color Wheels** (Shadows / Midtones / Highlights), **Monochrome** B&W channel mixer, **`.cube` 1D/3D LUTs**, Vignette, and Film Grain.
* **Geometry:** Straighten (including automatic horizon detection), Horizontal & Vertical perspective keystone, aspect-ratio **Crop** (e.g., `1:1`, `3:2`, `4:5`, `16:9`), and flip/rotate.
* **Detail:** Sharpness, Texture, Clarity, Dehaze, Luminance & Color Noise Reduction.
* **Spot Heal / Retouch:** Open **Spot heal / Retouch** and toggle **Heal spots**. Click dust specks or blemishes for automatic neighbor sampling + tone matching, or hold **`⌥` (Option) + click** to pick a manual sample source. All healed spots remain 100% non-destructive inside `.fphoto`.
* **1-Click Background Removal & Lift Subject:** Click **Remove BG** at the top of Develop to cut out the foreground subject cleanly, or **Lift Subject** to extract the subject onto its own transparent layer in Compose (`⌘1`).
* **Selective Masks:** Layer Linear, Radial, Brush, Luminance-range, Color-range, or on-device **Apple Vision** masks (**Subject**, **Person**, **Faces**) to adjust light/color locally or create clean cutouts.
* **Presets & Portable Recipes:** Preview built-in looks at adjustable intensity, save custom presets, apply a recipe across all photo layers or a batch of files (downloading `developed-photos.zip`), or import/export [portable JSON recipes](../forma-photo-recipe.md).

---

## Folder Filmstrip & Fast Culling (`⇧⌘O`)

1. Click **Folder…** (`⇧⌘O` or **File → Open Folder…**) and select any folder of photos, RAWs, HEICs, or `.fphoto` projects.
2. Browse the scrollable thumbnail filmstrip below the stage (`←` / `→` to step, filter by **All**, **Kept**, **Unflagged**, or **Rejected**).
3. Cull fast with keyboard shortcuts: **`P`** = Keep, **`X`** = Reject, **`U`** = Clear flag.
4. Your culling flags and per-photo Develop recipes are saved non-destructively into a hidden **`.forma-cull.json`** sidecar inside the folder without touching any original photo file.
5. Click **Sync → Kept** to apply your current Develop recipe across every kept shot, then **Export Kept…** to batch-render all kept photos into a ZIP archive.

---

## Camera RAW, 16-bit & 10-bit HDR Export (Mac)

Expand **RAW, optics and metadata** in Develop to process the preserved original inside Forma Photo's half-float linear Display P3 Metal `CIRAWFilter` pipeline:

* Adjust **Source exposure**, **Source temperature/tint shift**, **Manual lens distortion** (Brown-Conrady radial model with automatic corner fill), **RAW luminance/color noise**, **Camera lens correction**, and **RAW highlight recovery** (macOS 26+).
* **Include Develop edits (checked by default):** 16-bit Display P3 / Source ICC TIFF/PNG and **10-bit HLG HDR HEIC** exports run Develop **Light**, **Color**, **Tone Curves**, **1D/3D `.cube` LUTs**, **Monochrome**, **Detail** (Sharpness / Texture / Clarity / Dehaze / NR), **Vignette**, **Selective Masks**, and **Crop/Straighten** natively in Metal Core Image! *(HSL Color Mixer, Color Wheels, Perspective keystone, Film Grain, and Spot Heal still render in the SDR pipeline — use **Export image…** or **Export PSD…** to bake those, or **Add rendered layer** to bring a RAW render into Compose.)*
* **Privacy-first metadata:** GPS location and IPTC personal identifiers are **stripped by default** on export unless you uncheck **Remove location**, or strip all camera metadata in one click.

---

## Layering, Painting & Pasting into Docs / Slides

* Switch to **Compose** (`⌘1`) for brush painting, clone stamping, arrows, callout text, shapes, selections, blend modes, and resize/flatten.
* If a pixel filter warns because a text/brush/vector layer is active, use the **Layer help** panel on the right to click **Select Photo** or **Rasterize Layer** immediately.
* **Suite handoff:** Click **Copy PNG** (`⌘⇧C`) to copy the developed composition (automatically cropped if a single image layer has a Develop crop) and paste (`⌘V`) straight into **Forma Docs** or **Forma Slides**.
* **Save project (`⌘S`):** Saves all layers, Compose edits, Develop recipes, and preserved RAW/original bytes into a compact binary-stored ZIP **`.fphoto`** file.

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `⌘1` / `⌘2` | Switch to **Compose** / **Develop** |
| `⌘B` | Hide / unhide sidebar & inspector |
| `⇧⌘O` | Open photo folder for filmstrip & culling |
| `←` / `→`, `P` / `X` / `U` | Prev/Next photo · Keep / Reject / Clear flag (Filmstrip) |
| `\` (hold) | Peek **Before** original in Develop |
| Double-click slider | Reset adjustment to default |
| `⌘O` / `⌘S` | Open file / Save `.fphoto` project |
| `⌘⇧E` / `⌘⇧C` | Export PNG… / Copy PNG to clipboard |
| `⌘Z` / `⇧⌘Z` | Undo / Redo |
| `Esc` | Cancel white-balance picker, crop/mask drag, or help dialog |

## Project conflicts

**Save Project** writes an editable .fphoto. **Export image** produces a PNG. When a project opened in the native app changes in another window, saving to the same location offers **Save a Copy**, **Cancel** or **Overwrite**. A separate copy becomes the current save destination. Check the window title before saving again.
