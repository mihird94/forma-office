# How to Use Forma Slides

Forma Slides is a 16:9 presentation editor for `.pptx` and `.odp` decks with native editable tables, themes, layouts, live Canvas diagram embeds, speaker notes, presenter mode, and crisp vector PDF export.

---

## Building & Formatting Decks

* **Formats:** Open and save `.pptx` (PowerPoint OOXML) and `.odp` (OpenDocument Presentation) via fast native `fflate`/`FastZip` codecs.
* **Stage controls:** Drag, resize, and arrow-key nudge text boxes, shapes, images, and tables on a crisp 16:9 slide stage. Press **`⌘B`** (or `⌘\`) outside text boxes to hide/unhide the left slide filmstrip sidebar.
* **Themes & Layouts:** Switch quickly across **6 built-in themes** and **5 slide layouts** (title, section, content, two-column, blank).
* **Native editable tables:** Insert, populate, and restyle native PPTX tables rather than pasting static images.

---

## Integrating Diagrams & Photos

* **Live Canvas Diagrams:** Embed **Forma Canvas** diagrams (`.fcanvas` / `.excalidraw`) and refresh them in one click whenever your architecture diagram changes.
* **Photos from Forma Photo:** Adjust or mask a photo in **Forma Photo**, click **Copy PNG** (`⌘⇧C`), switch to **Forma Slides**, and press **`⌘V`** to drop a high-resolution composited PNG straight onto the current slide.

---

## Presenting & Exporting

* **Speaker Notes:** Write cue notes below the active slide; they stay visible during editing and presenter prep without cluttering the slide canvas.
* **Full-Screen Presenter Mode (`⌥⌘P`):** Launch full-screen slideshow mode with keyboard navigation (`←` / `→` / `Space` / `Esc`).
* **16:9 Vector PDF Export:** Export sharp, print-ready vector `.pdf` decks with crisp typography and scalable vector shapes.

---

## Creating Starter Decks via MCP

AI coding assistants using `mcp/forma-mcp` can generate structured `.pptx` decks (`title`, `subtitle`, `bullets`, `notes`, and `light` / `dark` / `ocean` themes) using `forma_create_slides` and open them directly in **Forma Slides**.

## Reconnecting a diagram

Select an image and choose a board from **Relink selected image**. The board must be available in the current workspace. Choose **Static image** to disconnect it. Refresh updates the picture in place and leaves its position, size and speaker notes intact.

PPTX keeps a Forma reference in the picture description. An editor that replaces the picture description can break the reference. PDF and ODP exports show a warning naming diagrams that become snapshots.
