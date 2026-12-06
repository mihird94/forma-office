# Forma Photo photographic editing roadmap

Compose remains the layer, drawing, annotation, and retouch workspace. Develop adds photographic controls to a raster layer in the same project. Preserve Finder and Cairn opening, editable project saves, PSD interchange, and PNG copy into Docs and Slides. Editing stays local and works offline.

## Build status

The four Develop phases are available in the standalone candidate. Build it with `npm run build:photo` and open `macos/build/Forma Photo.app`. The browser entry includes SDR Develop. The Mac app adds native camera-format development, color-managed source output, and Vision masks.

| Phase | Available in the candidate |
| --- | --- |
| 1. Foundation and Detail | Light, Color, and Detail controls, white balance sampling, clipping, RGB and luminance histograms, split comparison, resets, and undo. The preview processes reduced-resolution frames and coalesces rapid changes. Output renders at source resolution. |
| 2. Grading, geometry, and presets | Master and RGB curves, HSL and monochrome mixers, three color wheels, .cube LUTs, film controls, interactive crop, horizon suggestions, perspective, guides, ten thumbnail presets, custom presets, JSON, settings copy and paste, and batch ZIP export. |
| 3. Local assistance and masks | Statistical corrections, diagnostics, reference matching, an interactive auto-tone comparison, five editable mask types, and on-device Mac subject, person, face, and background selections. |
| 4. Professional imaging | Native HEIF and camera RAW development where supported by macOS, original-file preservation, ICC/P3 output, 16-bit TIFF and PNG, 10-bit HLG HEIC on macOS 14 or later, manual optics, supported camera lens correction, and EXIF/GPS inspection and export controls. |

## Starting point and scope

| Area | Reusable today | Work to add | Effort |
| --- | --- | --- | --- |
| Light and Color | miniPaint brightness, contrast, hue, saturation, vibrance and automatic color | Linear-light EV, highlights, shadows, whites, blacks, brilliance, temperature, tint, white balance sampling and automatic white balance | Moderate |
| Detail | Sharpen and denoise effects | Consistent sharpness, texture, clarity and dehaze, plus separate luminance and chroma noise reduction | Large |
| Workflow | Layers, editor action history, effect previews and a histogram | Fit-size live previews, parameter and group resets, before and after, split, per-channel and luminance histograms and clipping overlays | Moderate |
| Grading | Existing black-and-white, vignette and grain effects | RGB and per-channel curves, HSL ranges, three-way grading, monochrome mixer, LUT import and precise film controls | Large |
| Geometry | Crop, rotate, resize, ruler, grid and guides | Fractional straightening, horizon suggestions, perspective corrections, thirds, golden ratio, aspect ratios and editable crop | Large |
| Local tools | Existing auto color and native image decoding | Statistical corrections, blur and noise analysis, image diagnostics, reference palette and tone matching, manual and native subject masks | Large |
| Professional formats | Native HEIC opening and SDR raster interchange | EXIF inspector, profile-aware HEIC, ICC and Display P3, RAW and ProRAW development, high bit depth, HDR, and metadata export options | Large |

## Phase 1 Develop foundation

The first slice includes the Develop workspace, twelve Light and Color adjustments, white balance sampling and automatic white balance, comparison, clipping, histograms, grouped bypass, resets and undo. Projects retain the source pixels and editable recipe. PNG and raster PSD export render the developed appearance.

Ship a vertical slice for one selected raster layer. Add a versioned Develop recipe to the existing project. Keep its source pixels separate from derived previews and rendered output. Legacy documents open with neutral settings. Use a reduced preview cache, invalidate it when the source or recipe changes, and render at source resolution for export. Store numeric settings and group bypass flags. One slider gesture should make one undo step.

Sharpness, texture, clarity, dehaze, and separate luminance and chroma noise reduction share the preview and output renderer. The renderer processes full-size images in bands with an overlap for neighborhood effects. Compose effects remain available.

Keep miniPaint as the compositor. Its effects are partly live and partly destructive, and some raster tools sample the source directly. Verify source sampling, merge, flatten, duplication, undo and all export paths before extending recipes to those operations. Persist source data and recipe separately. Preserve encoded file bytes where required for profile and metadata retention.

## Phase 2 Grading, presets and geometry

Add master and RGB curves and the HSL mixer first. Add shadow, midtone and highlight color wheels, the black-and-white mixer, LUTs, adjustable vignette, and seeded grain after the preview and output kernels agree. Keep advanced controls collapsible.

Publish a validated versioned JSON recipe schema. Add Natural Enhancement, Muted Forest, Cinematic, Warm Golden Hour, Cool Urban, Landscape, Portrait, Vintage Film, Black and White, and Night Photography. Add preset thumbnails, intensity, custom saves, adjustment copy and paste, JSON import and export, then multi-file application.

Add straighten, suggested horizons, perspective, crop, aspect ratios and composition overlays. Save crop and masks in source coordinates. PNG output trims to the crop when the photo is the sole full-canvas layer. Composed and PSD outputs keep the project canvas and layer placement.

## Phase 3 Local assistance and masks

Build auto exposure, contrast, white balance and tone/color corrections as editable recipes. Add exposure, sharpness, blur and noise diagnostics. Use reference palettes and approximate tonal distributions to suggest editable recipes. Add brush, linear and radial masks, then luminance and color ranges, with overlay, inversion, feathering and independent adjustments. Make Vision foreground, person and face detection optional on supported systems. Add concise explanations, clipping guidance, preset descriptions, metadata help, and before and after demonstrations as controls land.

## Phase 4 Professional imaging

Prototype a native ImageIO and Core Image backend for original ICC/EXIF retention, P3, RAW/DNG/ProRAW, high-bit-depth processing, HDR and lens correction. Develop needs an explicit working color space and output transform. Verify actual profiles and color targets through display and file export before advertising wide-gamut accuracy. Add camera, lens, exposure and location inspection and metadata removal controls. Keep native acceleration behind the Develop rendering interface.

A separate Core Image probe on Apple M4 rendered 1600 × 1200 previews with three adjustments in about 3–4 ms warm. A 48 MP full-size render with pixel readback took 47 ms warm. These timings exclude WKWebView presentation and export encoding. Measure the complete path on 12 MP and 48 MP HEIC before choosing a production acceleration strategy.

## Acceptance checks

- A neutral recipe preserves existing output. Reopening a legacy and a developed project keeps all existing layers and restores the latest recipe.
- Before and after, clipping and split affect the preview. Export and PNG copy use the active recipe at original resolution.
- Crop, retouch, layer visibility and opacity, text, arrows, PSD export, and Cairn/Docs/Slides handoffs retain their existing behavior.
- Exercise keyboard and mouse control, undo while making edits, rapid changes, and memory use on full-size files in both browser and native WebKit.

## Candidate verification

- The production web build, 113 automated tests, web asset snapshot verifier, and strict signature verification passed.
- Browser end-to-end checks covered thumbnail preset preview, color curves and LUT import, the auto-tone demonstration, crop, a selective mask, project save and reopen, PNG and PSD, and a two-file batch ZIP. The crop exported at 200 × 200. Compose duplicated, merged, flattened, and undid edits to developed layers.
- The staged Mac app opened legacy and developed projects. Direct HEIC import and the private PNG clipboard passed at 4032 × 3024 and 8064 × 6048. WebKit rendered Detail in a worker. The last two warm Sharpness changes took 132–134 ms on the 12 MP fixture and 167–199 ms on the 48 MP fixture at the 1200-pixel preview size.
- An iPhone 12 Pro ProRAW file opened from LaunchServices and rendered at its oriented full size of 3024 × 4032. The native tests inspected 16-bit Display P3 TIFF, 16-bit PNG, 10-bit HLG HEIC, retained Display P3 from a HEIC source, and verified metadata removal. Manual optics changed the HEIC render. Automatic lens correction changed the render of a Panasonic GX80 RW2. The editor generated subject, person, face, and background-removal masks on a local portrait and exported a transparent PNG.
- An isolated Cairn Clips instance opened an OCR capture in the staged app and preserved the source capture. Automated paste checks covered Docs and Slides.

## File recipes and native output

A [Develop recipe](forma-photo-recipe.md) is a portable JSON document. A project can retain both its editable raster pixels and the original camera file. **Export native photo** uses the RAW, optics and metadata settings to render the original in a half-float linear Display P3 working space. The selected output format determines the final profile and depth. Use **Add rendered layer** to combine that result with Compose annotations and SDR Develop adjustments. PNG copy, ordinary PNG export and layered PSD use the 8-bit SDR composition.
