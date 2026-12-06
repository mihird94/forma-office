import { gradeIsActive, normalizeGrade } from './develop-grade.js';
import { geometryIsActive, normalizeGeometry } from './develop-geometry.js';
import { normalizeSpots } from './develop-heal.js';
import { normalizeMasks } from './develop-masks.js';
import { normalizeNativeSettings } from './develop-native.js';

// Develop recipes use bounded SDR adjustments. Exposure, white balance, and
// tonal shaping work in linear sRGB. Convert to display values at the end.
export const groups = {
  light: {
    exposure: ['Exposure', -5, 5, 0.05, 'Adjust light in EV stops. +1 EV doubles the linear light value.'],
    contrast: ['Contrast', -100, 100, 1, 'Expand or compress tones around middle gray.'],
    highlights: ['Highlights', -100, 100, 1, 'Adjust bright midtones.'],
    shadows: ['Shadows', -100, 100, 1, 'Adjust dark midtones.'],
    whites: ['Whites', -100, 100, 1, 'Adjust the brightest tones.'],
    blacks: ['Blacks', -100, 100, 1, 'Adjust the darkest tones.'],
    brightness: ['Brightness', -100, 100, 1, 'Lighten or darken the midtones.'],
    brilliance: ['Brilliance', -100, 100, 1, 'Open shadows and balance highlights.'],
  },
  color: {
    temperature: ['Temperature', -100, 100, 1, 'Shift the image toward blue or amber.'],
    tint: ['Tint', -100, 100, 1, 'Shift the image toward green or magenta.'],
    vibrance: ['Vibrance', -100, 100, 1, 'Adjust muted colors more strongly than vivid colors.'],
    saturation: ['Saturation', -100, 100, 1, 'Adjust color intensity across the image.'],
  },
  detail: {
    sharpness: ['Sharpness', 0, 100, 1, 'Strengthen fine edges. Increase gradually on grainy photos.'],
    texture: ['Texture', -100, 100, 1, 'Strengthen or soften mid-sized detail.'],
    clarity: ['Clarity', -100, 100, 1, 'Change local contrast across broader midtones.'],
    dehaze: ['Dehaze', -100, 100, 1, 'Change the contrast lost to atmospheric haze.'],
    luminanceNoise: ['Luminance noise reduction', 0, 100, 1, 'Smooth variations in brightness while retaining stronger edges.'],
    colorNoise: ['Color noise reduction', 0, 100, 1, 'Smooth colored speckles while retaining brightness detail.'],
  },
};

export function normalizeRecipe(input) {
  const recipe = {};
  for (const [group, fields] of Object.entries(groups)) {
    const values = input?.[group];
    recipe[group] = { enabled: values?.enabled !== false };
    for (const [key, [, min, max]] of Object.entries(fields)) {
      const value = values?.[key];
      recipe[group][key] = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;
    }
  }
  if (input?.grade) recipe.grade = normalizeGrade(input.grade);
  if (input?.geometry) recipe.geometry = normalizeGeometry(input.geometry);
  if (input?.masks?.length) recipe.masks = normalizeMasks(input.masks);
  if (input?.spots?.length) recipe.spots = normalizeSpots(input.spots);
  if (input?.native) recipe.native = normalizeNativeSettings(input.native);
  return recipe;
}

export function hasDevelopSettings(recipe, includeBypassed = false) {
  return !!recipe && Boolean(Object.keys(groups).some(group => hasGroupSettings(recipe[group], group, includeBypassed))
    || gradeIsActive(recipe.grade, includeBypassed) || geometryIsActive(recipe.geometry, includeBypassed)
    || recipe.spots?.length
    || recipe.masks?.some(mask => (includeBypassed || (mask.enabled && mask.opacity > 0)) &&
      (mask.cutout || hasGroupSettings(mask.light, 'light', includeBypassed) || hasGroupSettings(mask.color, 'color', includeBypassed))));
}

export function hasGroupSettings(values, group, includeBypassed = false) {
  return !!values && (includeBypassed || values.enabled !== false)
    && Object.keys(groups[group]).some(key => Number.isFinite(values[key]) && values[key] !== 0);
}

const toLinear = Float32Array.from({ length: 256 }, (_, byte) => {
  const value = byte / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
});

const encode = Uint8Array.from({ length: 8193 }, (_, index) => {
  const value = index / 8192;
  return Math.round(255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055));
});
const byte = linear => linear <= 0 ? 0 : linear >= 1 ? 255 : encode[Math.round(linear * 8192)];
const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
export const displayLuminance = (r, g, b) => byte(luminance(toLinear[r], toLinear[g], toLinear[b]));

export function estimateWhiteBalance(pixels, automatic = false) {
  let red = 0, green = 0, blue = 0, samples = 0;
  for (let i = 0; i < pixels.length; i += automatic ? 28 : 4) {
    if (pixels[i + 3] < 128) continue;
    const r = toLinear[pixels[i]], g = toLinear[pixels[i + 1]], b = toLinear[pixels[i + 2]];
    const maximum = Math.max(r, g, b);
    const minimum = Math.min(r, g, b);
    if (minimum <= 0.015 || maximum >= 0.95 || (automatic && minimum < maximum * 0.42)) continue;
    red += r;
    green += g;
    blue += b;
    samples++;
  }
  if (samples < (automatic ? 8 : 1)) return null;
  const temperature = Math.round(90 * Math.log2(blue / red));
  const tint = Math.round(Math.log2(green / Math.sqrt(red * blue)) / (1 / 230 + 1 / 450));
  return normalizeRecipe({ color: { temperature, tint } }).color;
}

const smooth = (low, high, value) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

export function createPixelAdjuster(recipe) {
  if (!hasGroupSettings(recipe?.light, 'light') && !hasGroupSettings(recipe?.color, 'color')) return null;
  const defaults = normalizeRecipe();
  const light = recipe.light?.enabled ? recipe.light : defaults.light;
  const color = recipe.color?.enabled ? recipe.color : defaults.color;
  const exposure = 2 ** light.exposure;
  const redGain = exposure * 2 ** (color.temperature / 180 + color.tint / 450);
  const greenGain = exposure * 2 ** (-color.tint / 230);
  const blueGain = exposure * 2 ** (-color.temperature / 180 + color.tint / 450);
  const contrast = 2 ** (light.contrast / 110);
  const saturation = 1 + color.saturation / 100;
  const vibrance = color.vibrance / 125;
  const toneTable = Float32Array.from({ length: 4097 }, (_, index) => {
    const value = index / 4096;
    const mid = 4 * value * (1 - value);
    return (value - 0.18) * (contrast - 1)
      + light.brightness * 0.004 * mid
      + light.highlights * 0.0035 * smooth(0.30, 0.8, value)
      + light.shadows * 0.002 * (1 - smooth(0.06, 0.45, value)) * smooth(0, 0.08, value)
      + light.whites * 0.003 * smooth(0.65, 1, value)
      + light.blacks * 0.001 * (1 - smooth(0, 0.22, value))
      + light.brilliance * 0.0014 * (smooth(0, 0.13, value) * (1 - smooth(0.2, 0.5, value))
        - smooth(0.65, 1, value));
  });
  return pixels => {
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      const r = toLinear[pixels[i]] * redGain;
      const g = toLinear[pixels[i + 1]] * greenGain;
      const b = toLinear[pixels[i + 2]] * blueGain;
      const y = luminance(r, g, b);
      const shifted = y + toneTable[Math.min(4096, Math.round(y * 4096))];
      const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(0.001, r, g, b);
      const intensity = Math.max(0, saturation + vibrance * (1 - chroma));
      pixels[i] = byte(shifted + (r - y) * intensity);
      pixels[i + 1] = byte(shifted + (g - y) * intensity);
      pixels[i + 2] = byte(shifted + (b - y) * intensity);
    }
  };
}
