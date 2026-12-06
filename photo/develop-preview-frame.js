import { displayLuminance } from './develop-recipe.js';
import { renderDeveloped } from './develop-render.js';
import { developSurface } from './develop-surface.js';

export function buildPreview(source, recipe, sourceWidth, clipping) {
  const output = developSurface();
  const mask = clipping ? developSurface() : null;
  if (mask) {
    mask.width = source.width;
    mask.height = source.height;
  }
  const maskContext = mask?.getContext('2d');
  const bins = Array.from({ length: 4 }, () => new Uint32Array(256));
  let count = 0, shadows = 0, highlights = 0, row = 0;
  renderDeveloped(output, source, recipe, Infinity, band => {
    const { data, width, height } = band;
    const overlay = maskContext?.createImageData(width, height);
    for (let i = 0; i < data.length; i += 4) {
      if (!data[i + 3]) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const high = Math.max(r, g, b) >= 254;
      const low = Math.max(r, g, b) <= 1;
      bins[0][r]++;
      bins[1][g]++;
      bins[2][b]++;
      bins[3][displayLuminance(r, g, b)]++;
      count++;
      highlights += Number(high);
      shadows += Number(low);
      if (overlay && (high || low)) {
        overlay.data[i] = high ? 255 : 46;
        overlay.data[i + 1] = high ? 63 : 138;
        overlay.data[i + 2] = high ? 89 : 250;
        overlay.data[i + 3] = 185;
      }
    }
    if (overlay) maskContext.putImageData(overlay, 0, row);
    row += height;
  }, sourceWidth);
  return { output, mask, bins, count, shadows, highlights };
}

