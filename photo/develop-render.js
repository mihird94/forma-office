import { createDetailAdjuster } from './develop-detail.js';
import { applyGeometry, geometryIsActive } from './develop-geometry.js';
import { createGradeAdjuster } from './develop-grade.js';
import { applySpotHeal } from './develop-heal.js';
import { createSelectiveAdjuster } from './develop-masks.js';
import { createPixelAdjuster } from './develop-recipe.js';

export function copyImage(canvas, source, maxSide = Infinity) {
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  const scale = Math.min(1, maxSide / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return ctx;
}

export function renderDeveloped(canvas, source, recipe, maxSide, data, sourceWidth = source.naturalWidth || source.width) {
  const ctx = copyImage(canvas, source, maxSide);
  if (recipe?.spots?.length) applySpotHeal(canvas, recipe.spots);
  const adjust = createPixelAdjuster(recipe);
  const { width, height } = canvas;
  const detail = createDetailAdjuster(recipe, width, height);
  const grade = createGradeAdjuster(recipe?.grade, width, height, sourceWidth);
  const masks = createSelectiveAdjuster(recipe, width, height);
  const geometry = geometryIsActive(recipe?.geometry);
  // Keep the scratch buffer bounded and read the next band before writing
  // this one so that each neighborhood sees the same original pixels.
  const halo = detail?.radius ?? 0;
  const bandHeight = Math.max(halo, Math.floor(1_048_576 / width), 1);
  const read = y => {
    const from = Math.max(0, y - halo);
    const length = Math.min(bandHeight, height - y);
    const to = Math.min(height, y + length + halo);
    return { start: y - from, length, band: ctx.getImageData(0, from, width, to - from) };
  };
  if (adjust || detail || grade || masks) {
    let current = read(0);
    for (let y = 0; y < height; y += bandHeight) {
      const { band, start, length } = current;
      current = y + bandHeight < height ? read(y + bandHeight) : undefined;
      const pixels = band.data.subarray(start * width * 4, (start + length) * width * 4);
      const sourcePixels = masks && pixels.slice();
      detail?.apply(band.data, band.height, start, start + length);
      const region = new ImageData(pixels, width, length);
      adjust?.(region.data);
      grade?.(region.data, y);
      masks?.(region.data, sourcePixels, y);
      ctx.putImageData(region, 0, y);
      if (!geometry) data?.(region);
    }
  }
  if (geometry) applyGeometry(canvas, recipe.geometry);
  if (data && (geometry || !(adjust || detail || grade || masks))) {
    for (let y = 0; y < height; y += bandHeight) {
      data(ctx.getImageData(0, y, width, Math.min(height - y, bandHeight)));
    }
  }
}
