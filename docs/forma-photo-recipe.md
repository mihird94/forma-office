# Forma Photo Develop recipe format

Use **Develop → Presets and recipes → Export recipe** to save a JSON template, or **Import recipe** to apply one to the selected photo layer. Forma applies the recipe as one undoable change. The file carries settings and optional LUT or mask assets. It can be applied to a different image.

```json
{
  "format": "forma-photo-develop",
  "version": 1,
  "name": "Gentle evening adjustment",
  "recipe": {
    "light": { "exposure": 0.35, "highlights": -24, "shadows": 15 },
    "color": { "temperature": 18, "vibrance": 10 },
    "detail": { "luminanceNoise": 20, "colorNoise": 32 }
  }
}
```

Fields can be omitted. Omitted values use neutral settings, and numeric settings clamp to the supported bounds. Include `"enabled": false` in Light, Color, Detail, grading or geometry to bypass that group while retaining its values. Recipe imports validate the envelope and LUT dimensions and entries. Unknown fields are ignored.

| Group | Fields and limits |
| --- | --- |
| `light` | `exposure` from −5 to +5 EV. Contrast, highlights, shadows, whites, blacks, brightness, and brilliance use −100 to +100. |
| `color` | `temperature`, `tint`, `vibrance`, and `saturation` from −100 to +100. |
| `detail` | `sharpness`, `luminanceNoise`, and `colorNoise` from 0 to 100. Texture, clarity, and dehaze use −100 to +100. |
| `grade.curves` | Up to 24 ordered `[input, output]` points between 0 and 1 for master, red, green, and blue. |
| `grade.mixer` | Eight objects in red, orange, yellow, green, aqua, blue, purple, magenta order. Hue shifts range from −180 to +180°. Saturation and lightness range from −100 to +100. |
| `grade.wheels` | `shadows`, `midtones`, `highlights` objects with hue from 0 to 359° and amount from 0 to 100. |
| Other grading | `monochrome`, `monochromeAmount` from 0 to 1, and `blackWhite` with eight signed mixer values. `film` holds `vignette` (−100…100), `midpoint` (10…90), `feather` (5…100), `grain` (0…100), `grainSize` (1…12). |
| LUT | `grade.lut` contains `dimensions` (1 or 3), `size`, RGB domain `min` and `max`, and a flat RGB `values` array. A 3D cube uses red-fastest order. Up to 65 points per 3D axis or 4096 1D entries. `lutAmount` ranges from 0 to 100. |
| `geometry` | `angle` from −45 to +45°, `vertical` and `horizontal` from −75 to +75, and the normalized `crop` rectangle `[left, top, right, bottom]`. |
| `masks` | Up to 20 mask records. Types are brush, linear, radial, luminance, color, subject, person and faces. Positions use normalized source coordinates. Each mask can hold independent Light and Color values, `enabled`, `invert`, `cutout`, `feather` from 0 to 100, and `opacity` from 0 to 1 (defaults to 1). Native selections embed a PNG mask. For complex brushes and generated masks, export an existing recipe as a template. |
| `native` | Mac source development controls. `exposure` is in EV, `temperature` is a shift in kelvins, `tint` spans −100…100, and `optics` spans −1…1. The output profile is `source`, `p3`, or `srgb`. The format is `tiff16`, `png16`, `jpeg`, or `hdr` (10-bit HLG HEIC). Metadata controls include `stripMetadata` and `removeLocation`. |

Native details depend on the input format and the macOS decoder. The native store retains the original file inside `.fphoto` when available. Exporting a recipe carries adjustment parameters and optional mask or LUT assets. Exporting a project also carries source pixels, original photo data, and layers. If sharing an original-bearing project, its original files can still include capture metadata and location. Use a rendered photo export and the metadata controls when you want to remove those fields.
