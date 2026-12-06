import { displayLuminance, estimateWhiteBalance, normalizeRecipe } from './develop-recipe.js';

export function analyzePhoto(pixels, width) {
  const histogram = new Uint32Array(256);
  const palette = new Uint32Array(4096);
  const yAt = index => displayLuminance(pixels[index], pixels[index + 1], pixels[index + 2]);
  let count = 0, saturation = 0, edge = 0, noise = 0, flat = 0, comparisons = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const luma = yAt(i);
    histogram[luma]++;
    count++;
    saturation += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    palette[(r >> 4) * 256 + (g >> 4) * 16 + (b >> 4)]++;
    const position = i / 4;
    if (position % 4 !== 0 || position % width === 0 || position % width === width - 1
        || position < width || position + width >= pixels.length / 4) continue;
    const left = yAt(i - 4), right = yAt(i + 4), top = yAt(i - width * 4), bottom = yAt(i + width * 4);
    const gradient = (Math.abs(right - left) + Math.abs(bottom - top)) / 2;
    edge += gradient;
    comparisons++;
    if (gradient < 8) {
      noise += Math.abs(luma - (left + right + top + bottom) / 4);
      flat++;
    }
  }
  const percentile = quantile => {
    const target = Math.max(1, Math.ceil(count * quantile));
    let total = 0;
    for (let i = 0; i < 256; i++) {
      total += histogram[i];
      if (total >= target) return i;
    }
    return 0;
  };
  const ordered = [...palette.keys()].filter(i => palette[i]).sort((a, b) => palette[b] - palette[a]);
  const colors = [];
  for (const i of ordered) {
    const candidate = [(i >> 8) * 16 + 8, ((i >> 4) & 15) * 16 + 8, (i & 15) * 16 + 8];
    if (colors.some(existing => Math.hypot(...candidate.map((v, c) => v - existing[c])) < 50)) continue;
    colors.push(candidate);
    if (colors.length === 6) break;
  }
  return {
    count, percentile, colors, saturation: saturation / Math.max(1, count),
    clippedShadows: (histogram[0] + histogram[1]) / Math.max(1, count),
    clippedHighlights: (histogram[254] + histogram[255]) / Math.max(1, count),
    sharpness: edge / Math.max(1, comparisons), noise: noise / Math.max(1, flat),
    balance: estimateWhiteBalance(pixels, true),
  };
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const linear = value => value <= 10 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4;

export function adaptPhoto(recipe, sample, command) {
  const next = normalizeRecipe(recipe);
  if (!sample.count) return next;
  const { percentile } = sample;
  if (command !== 'contrast') {
    next.light.exposure = Math.round(clamp(Math.log2(0.18 / Math.max(0.015, linear(percentile(0.5)))), -2, 2) * 20) / 20;
  }
  if (command !== 'exposure') {
    const range = percentile(0.93) - percentile(0.07);
    next.light.contrast = Math.round(clamp((180 - range) * 0.38, -28, 35));
  }
  if (command === 'tone' || command === 'enhance') {
    next.light.enabled = true;
    next.light.shadows = Math.round(clamp((44 - percentile(0.15)) * 0.7, -12, 32));
    next.light.highlights = Math.round(clamp((222 - percentile(0.95)) * 0.45, -25, 15));
    next.light.whites = Math.round(clamp((244 - percentile(0.99)) * 0.4, -18, 16));
    next.light.blacks = Math.round(clamp((12 - percentile(0.025)) * 0.6, -18, 8));
    next.light.brilliance = 8;
  }
  if (command === 'enhance') {
    next.color.enabled = true;
    if (sample.balance) {
      next.color.temperature = sample.balance.temperature;
      next.color.tint = sample.balance.tint;
    }
    next.color.vibrance = Math.round(clamp((0.25 - sample.saturation) * 85, -15, 22));
  }
  next.light.enabled = true;
  return next;
}

export function matchPhoto(recipe, source, reference) {
  if (!source.count || !reference.count) return normalizeRecipe(recipe);
  const curves = [[0, 0]];
  for (const quantile of [0.1, 0.25, 0.5, 0.75, 0.9]) {
    const x = source.percentile(quantile) / 255;
    const y = reference.percentile(quantile) / 255;
    if (x > curves.at(-1)[0] + 0.025 && x < 0.975) curves.push([x, x + (y - x) * 0.85]);
  }
  curves.push([1, 1]);
  const next = normalizeRecipe({
    ...recipe,
    grade: { ...recipe.grade, enabled: true, curves: { ...recipe.grade?.curves, master: curves } },
  });
  next.color.enabled = true;
  next.color.saturation = Math.round(clamp((reference.saturation - source.saturation) * 155, -45, 45));
  if (source.balance && reference.balance) {
    next.color.temperature = Math.round(clamp(source.balance.temperature - reference.balance.temperature, -70, 70));
    next.color.tint = Math.round(clamp(source.balance.tint - reference.balance.tint, -70, 70));
  }
  return next;
}
