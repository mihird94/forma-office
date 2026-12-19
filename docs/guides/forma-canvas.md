# How to Use Forma Canvas

Forma Canvas is an infinite SVG whiteboard compatible with Excalidraw v2 (`.excalidraw`) and `.fcanvas`, designed for architecture diagrams, flowcharts, wireframes, and mind maps.

---

## Drawing & Smart Connectors

* **Formats:** Open and save `.fcanvas` and `.excalidraw`; export crisp `.svg`, `.png`, and `.pdf`.
* **Styles:** Switch between **Sketchy** (hand-drawn aesthetic) and **Clean** (precision geometric vector) styles.
* **Smart bound connectors:** Attach arrows and connectors cleanly to boxes, circles, and diamonds — moving or resizing a shape keeps every attached connector anchored automatically.

---

## Importing Mermaid Diagrams

Turn text diagrams into editable visual boards in seconds:

1. Use the **Mermaid Import** option in **Forma Canvas**.
2. Paste a Mermaid flowchart (`flowchart TD` / `flowchart LR`).
3. Forma lays out native editable Canvas nodes and bound connectors you can rearrange, restyle, or annotate immediately.

---

## Embedding Diagrams in Docs & Slides

* Diagrams saved in **Forma Canvas** can be embedded directly into **Forma Docs** and **Forma Slides** with **1-click Refresh** whenever you update the diagram.
* AI assistants connected to `mcp/forma-mcp` can also scaffold `.fcanvas` / `.excalidraw` boards directly from Mermaid definitions or starter templates (`blank`, `architecture`, `mindmap`, `kanban`) via `forma_create_canvas` and open them immediately.

## Exchanging images

Excalidraw export embeds PNG, JPEG, GIF and WebP images. It reuses identical image data and carries image crop, rotation and flip settings. Sticky notes convert to rounded rectangles with text. Choose **Save .fcanvas** to keep notes editable in their original form or when an image type cannot be embedded.
