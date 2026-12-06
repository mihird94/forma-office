import { hasGroupSettings } from './develop-recipe.js';

const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Separable running sums keep the cost independent of radius. Clamp the
// sample coordinates at document edges and feed a halo at internal band edges.
function blur(field, width, height, radius) {
  const horizontal = new Float32Array(field.length);
  const result = new Float32Array(field.length);
  const size = 2 * radius + 1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = radius * field[row];
    for (let x = 0; x <= radius; x++) sum += field[row + Math.min(x, width - 1)];
    for (let x = 0; x < width; x++) {
      horizontal[row + x] = sum / size;
      sum += field[row + Math.min(width - 1, x + radius + 1)] - field[row + Math.max(0, x - radius)];
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = radius * horizontal[x];
    for (let y = 0; y <= radius; y++) sum += horizontal[Math.min(y, height - 1) * width + x];
    for (let y = 0; y < height; y++) {
      result[y * width + x] = sum / size;
      sum += horizontal[Math.min(height - 1, y + radius + 1) * width + x]
        - horizontal[Math.max(0, y - radius) * width + x];
    }
  }
  return result;
}

export function createDetailAdjuster(recipe, width, height) {
  const values = recipe?.detail;
  if (!hasGroupSettings(values, 'detail')) return null;

  const scale = Math.max(0.65, Math.min(4, Math.max(width, height) / 1200));
  const fineRadius = Math.max(1, Math.round(scale));
  const textureRadius = Math.max(fineRadius + 1, Math.round(3 * scale));
  const clarityRadius = Math.max(textureRadius + 1, Math.round(12 * scale));
  const needsFine = values.sharpness || values.texture || values.luminanceNoise || values.colorNoise;
  const needsTexture = values.texture || values.clarity;
  const radius = values.clarity ? clarityRadius : needsTexture ? textureRadius : needsFine ? fineRadius : 0;

  return {
    radius,
    apply(pixels, rows, start, end) {
      const count = width * rows;
      const lum = new Float32Array(count);
      let hasAlpha = false;
      for (let p = 0; p < count; p++) {
        const i = p * 4;
        lum[p] = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
        hasAlpha ||= pixels[i + 3] !== 255;
      }

      const alpha = hasAlpha ? Float32Array.from(lum, (_, p) => pixels[p * 4 + 3] / 255) : null;
      const convolve = (plane, r) => blur(plane, width, rows, r);
      const fineWeights = alpha && needsFine ? convolve(alpha, fineRadius) : null;
      const textureWeights = alpha && needsTexture ? convolve(alpha, textureRadius) : null;
      const clarityWeights = alpha && values.clarity ? convolve(alpha, clarityRadius) : null;
      const weighted = plane => alpha ? plane.map((value, p) => value * alpha[p]) : plane;
      const weightedLum = weighted(lum);
      const fine = needsFine ? convolve(weightedLum, fineRadius) : null;
      const texture = needsTexture ? convolve(weightedLum, textureRadius) : null;
      const clarity = values.clarity ? convolve(weightedLum, clarityRadius) : null;
      const redChroma = values.colorNoise && convolve(weighted(lum.map((value, p) => pixels[p * 4] - value)), fineRadius);
      const blueChroma = values.colorNoise && convolve(weighted(lum.map((value, p) => pixels[p * 4 + 2] - value)), fineRadius);
      const unweight = (plane, weights, p, fallback) => !plane ? fallback
        : weights ? (weights[p] > 0.0001 ? plane[p] / weights[p] : fallback) : plane[p];

      for (let p = start * width; p < end * width; p++) {
        const i = p * 4;
        if (!pixels[i + 3]) continue;

        const y = lum[p];
        const low = unweight(fine, fineWeights, p, y);
        const mid = unweight(texture, textureWeights, p, low);
        const broad = unweight(clarity, clarityWeights, p, mid);
        const edge = y - low;
        const midtone = Math.max(0, 1 - Math.abs(y - 128) / 128);
        // Suppress noise without smearing a strong boundary or sharpening
        // the same low-contrast speckle that a user asks us to remove.
        const diminish = Math.max(0, 1 - Math.abs(edge) / 48) * values.luminanceNoise / 100;
        const change = edge * ((values.sharpness / 60) * (1 - diminish) - diminish)
          + (low - mid) * values.texture / 90 + (mid - broad) * midtone * values.clarity / 70;
        const haze = values.dehaze / 100;
        const tone = (y + change - 190) * (haze >= 0 ? 1 / (1 - haze * 0.24) : (1 + haze * 0.24)) + 190;

        let r = pixels[i] - y;
        let b = pixels[i + 2] - y;
        const strength = values.colorNoise / 100 * Math.max(0.18, 1 - Math.abs(edge) / 70);
        if (strength) {
          r += (unweight(redChroma, fineWeights, p, r) - r) * strength;
          b += (unweight(blueChroma, fineWeights, p, b) - b) * strength;
        }
        pixels[i] = tone + r;
        pixels[i + 1] = tone - (0.2126 * r + 0.0722 * b) / 0.7152;
        pixels[i + 2] = tone + b;
      }
    },
  };
}
