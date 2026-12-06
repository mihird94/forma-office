import { createPixelAdjuster, displayLuminance, normalizeRecipe } from './develop-recipe.js';
import { decodeMaskImage, developSurface } from './develop-surface.js';

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const numeric = (value, min, max, fallback) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
const point = (value, fallback) => [numeric(value?.[0], 0, 1, fallback[0]), numeric(value?.[1], 0, 1, fallback[1])];
const maskTypes = new Set(['brush', 'linear', 'radial', 'luminance', 'color', 'subject', 'person', 'faces']);
const naturalImages = new Map();

export function normalizeMasks(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(0, 20).filter(mask => maskTypes.has(mask?.type)).map(mask => {
    const adjustments = normalizeRecipe({ light: mask.light, color: mask.color });
    const minimum = numeric(mask.low, 0, 1, 0.25);
    const raster = typeof mask.raster === 'string' && mask.raster.length < 4_000_000 &&
      /^data:image\/png;base64,/.test(mask.raster) ? mask.raster : undefined;
    const result = {
      type: mask.type,
      name: typeof mask.name === 'string' ? mask.name.slice(0, 90) : mask.type,
      enabled: mask.enabled !== false, invert: mask.invert === true, cutout: mask.cutout === true,
      opacity: numeric(mask.opacity, 0, 1, 1),
      feather: numeric(mask.feather, 0, 100, 45),
      origin: point(mask.origin, [0.35, 0.42]), target: point(mask.target, [0.65, 0.6]),
      low: minimum, high: numeric(mask.high, minimum, 1, 0.75),
      hue: numeric(mask.hue, 0, 359, 0), tolerance: numeric(mask.tolerance, 4, 180, 38),
      radius: numeric(mask.radius, 0.005, 0.4, 0.055),
      light: adjustments.light, color: adjustments.color,
    };
    if (mask.type === 'brush') {
      result.strokes = Array.isArray(mask.strokes) ? mask.strokes.slice(0, 80)
        .filter(stroke => Array.isArray(stroke?.points) && stroke.points.length)
        .map(stroke => ({
          radius: numeric(stroke.radius, 0.005, 0.4, result.radius),
          points: stroke.points.slice(0, 800).map(p => point(p, [0.5, 0.5])),
        })) : [];
    }
    if (raster) result.raster = raster;
    return result;
  });
}

export async function prepareDevelopMasks(recipe) {
  await Promise.all((recipe?.masks ?? []).filter(mask => mask.raster).map(mask => loadRasterMask(mask.raster)));
}

function loadRasterMask(data) {
  let cached = naturalImages.get(data);
  if (cached) {
    naturalImages.delete(data);
    naturalImages.set(data, cached);
    return cached;
  }
  cached = Promise.resolve().then(async () => {
    const element = await decodeMaskImage(data);
    const width = element.naturalWidth || element.width;
    const height = element.naturalHeight || element.height;
    if (width * height > 2_000_000) throw new Error('Native mask dimensions exceed the supported size.');
    const canvas = developSurface();
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(element, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, width, height);
    element.close?.();
    const alpha = Uint8Array.from({ length: width * height }, (_, i) => pixels[i * 4] * pixels[i * 4 + 3] / 255);
    cached.pixels = { width, height, alpha };
  });
  naturalImages.set(data, cached);
  cached.catch(() => { if (naturalImages.get(data) === cached) naturalImages.delete(data); });
  // Small masks are cached, while recipes keep the compressed PNG to reopen.
  while (naturalImages.size > 70) naturalImages.delete(naturalImages.keys().next().value);
  return cached;
}

export function pixelHue(r, g, b) {
  const high = Math.max(r, g, b), low = Math.min(r, g, b), delta = high - low;
  return !delta ? 0 : (60 * (high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4) + 360) % 360;
}

const smooth = (low, high, value) => {
  const t = clamp((value - low) / Math.max(0.0001, high - low));
  return t * t * (3 - 2 * t);
};

function paintBrush(mask, width, height) {
  if (!mask.strokes.length) return null;
  const scale = Math.min(1, 1024 / Math.max(width, height));
  const canvas = developSurface();
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const cap = developSurface();
  for (const stroke of mask.strokes) {
    const radius = Math.max(0.75, stroke.radius * Math.min(canvas.width, canvas.height));
    const diameter = radius * 2;
    cap.width = cap.height = Math.max(2, Math.ceil(diameter));
    const pen = cap.getContext('2d');
    const center = cap.width / 2;
    const gradient = pen.createRadialGradient(center, center, center * (1 - Math.max(0.01, mask.feather / 100)), center, center, center);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    pen.fillStyle = gradient;
    pen.fillRect(0, 0, cap.width, cap.height);
    let last;
    for (const [x, y] of stroke.points) {
      const px = x * canvas.width, py = y * canvas.height;
      if (last) {
        const steps = Math.max(1, Math.ceil(Math.hypot(px - last[0], py - last[1]) / Math.max(1, radius * 0.24)));
        for (let i = 1; i < steps; i++) {
          ctx.drawImage(cap, last[0] + (px - last[0]) * i / steps - center, last[1] + (py - last[1]) * i / steps - center);
        }
      }
      ctx.drawImage(cap, px - center, py - center);
      last = [px, py];
    }
  }
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: data.width, height: data.height, alpha: Uint8Array.from({ length: data.width * data.height }, (_, i) => data.data[i * 4 + 3]) };
}

export function createMaskSampler(mask, width, height) {
  const plane = mask.type === 'brush' ? paintBrush(mask, width, height) : naturalImages.get(mask.raster)?.pixels;
  if (!plane && ['subject', 'person', 'faces'].includes(mask.type)) return () => 0;
  const [ox, oy] = mask.origin, [tx, ty] = mask.target;
  const dx = tx - ox, dy = ty - oy;
  const squared = Math.max(0.00001, dx * dx + dy * dy);
  const feather = Math.max(0.003, mask.feather / 100);
  const radialX = Math.max(0.008, Math.abs(dx)), radialY = Math.max(0.008, Math.abs(dy));
  return (x, y, r, g, b) => {
    let intensity = 0;
    if (plane) {
      const u = clamp(x * plane.width - 0.5, 0, plane.width - 1);
      const v = clamp(y * plane.height - 0.5, 0, plane.height - 1);
      const i = Math.floor(u), j = Math.floor(v);
      const ii = Math.min(plane.width - 1, i + 1), jj = Math.min(plane.height - 1, j + 1);
      const fx = u - i, fy = v - j, row = j * plane.width, next = jj * plane.width;
      intensity = ((1 - fy) * ((1 - fx) * plane.alpha[row + i] + fx * plane.alpha[row + ii])
        + fy * ((1 - fx) * plane.alpha[next + i] + fx * plane.alpha[next + ii])) / 255;
      if (mask.type !== 'brush') {
        const softened = 1 - feather * 0.49;
        intensity = smooth(1 - softened, softened, intensity);
      }
    } else if (mask.type === 'linear') {
      const progress = ((x - ox) * dx + (y - oy) * dy) / squared;
      intensity = 1 - smooth(0.5 - feather / 2, 0.5 + feather / 2, progress);
    } else if (mask.type === 'radial') {
      intensity = 1 - smooth(1 - feather, 1, Math.hypot((x - ox) / radialX, (y - oy) / radialY));
    } else if (mask.type === 'luminance') {
      const y = displayLuminance(r, g, b) / 255;
      const margin = feather * 0.25;
      intensity = smooth(mask.low - margin, mask.low, y) * (1 - smooth(mask.high, mask.high + margin, y));
    } else if (mask.type === 'color') {
      const hue = pixelHue(r, g, b);
      const d = Math.abs(hue - mask.hue);
      const angle = Math.min(d, 360 - d);
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      intensity = (1 - smooth(mask.tolerance * (1 - feather), mask.tolerance, angle)) * smooth(3, 26, spread);
    }
    return mask.opacity * (mask.invert ? 1 - intensity : intensity);
  };
}

export function createSelectiveAdjuster(recipe, width, height) {
  const selected = (recipe?.masks ?? []).filter(mask => mask.enabled && mask.opacity > 0)
    .map(mask => ({ mask, adjust: createPixelAdjuster(mask) })).filter(({ mask, adjust }) => adjust || mask.cutout)
    .map(({ mask, adjust }) => ({ adjust, cutout: mask.cutout, sample: createMaskSampler(mask, width, height) }));
  if (!selected.length) return null;
  return (pixels, source, row) => {
    const adjusted = new Uint8ClampedArray(pixels.length);
    for (const { adjust, sample, cutout } of selected) {
      adjusted.set(pixels);
      adjust?.(adjusted);
      for (let i = 0; i < pixels.length; i += 4) {
        if (!pixels[i + 3]) continue;
        const p = i / 4, x = (p % width + 0.5) / width, y = (row + Math.floor(p / width) + 0.5) / height;
        const weight = sample(x, y, source[i], source[i + 1], source[i + 2]);
        for (let channel = 0; channel < 3; channel++) {
          pixels[i + channel] += (adjusted[i + channel] - pixels[i + channel]) * weight;
        }
        if (cutout) pixels[i + 3] *= 1 - weight;
      }
    }
  };
}

export function rasterizeMaskDataUrl(mask, sourceCanvas, maxSide = 512) {
  if (mask.raster) return mask.raster;
  if (!sourceCanvas?.width || !sourceCanvas?.height) return undefined;
  const scale = Math.min(1, maxSide / Math.max(sourceCanvas.width, sourceCanvas.height));
  const width = Math.max(1, Math.round(sourceCanvas.width * scale));
  const height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const scratch = developSurface();
  scratch.width = width;
  scratch.height = height;
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(sourceCanvas, 0, 0, width, height);
  const srcData = ctx.getImageData(0, 0, width, height);
  const sample = createMaskSampler({ ...mask, invert: false, opacity: 1 }, width, height);
  const out = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const v = Math.round(clamp(sample((x + 0.5) / width, (y + 0.5) / height, srcData.data[i], srcData.data[i + 1], srcData.data[i + 2])) * 255);
      out.data[i] = v;
      out.data[i + 1] = v;
      out.data[i + 2] = v;
      out.data[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const url = scratch.toDataURL('image/png');
  scratch.width = scratch.height = 1;
  return url;
}
