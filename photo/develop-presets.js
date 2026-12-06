import { curveChannels, gradeZones, normalizeGrade } from './develop-grade.js';
import { normalizeGeometry } from './develop-geometry.js';
import { groups, normalizeRecipe } from './develop-recipe.js';

const format = 'forma-photo-develop';
const maximumSize = 16_000_000;
const presetKey = 'forma-photo-presets-v1';
const clipboardKey = 'forma-photo-recipe-clipboard-v1';

const film = (grain, vignette, feather = 70) => ({ film: { grain, vignette, feather } });
export const builtInPresets = [
  ['Natural Enhancement', 'A small lift in shadow detail and muted colors.', { light: { shadows: 17, highlights: -14, contrast: 8 }, color: { vibrance: 12 } }],
  ['Muted Forest', 'Quiet yellow and green tones with a cooler shadow tint.', { light: { blacks: 12 }, color: { saturation: -18, temperature: -7 }, grade: { wheels: { shadows: { hue: 145, amount: 8 } } } }],
  ['Cinematic', 'Cool shadows and warm highlights with softer whites.', { light: { contrast: 20, whites: -17 }, color: { saturation: -10 }, grade: { wheels: { shadows: { hue: 195, amount: 18 }, highlights: { hue: 35, amount: 12 } }, ...film(0, -15) } }],
  ['Warm Golden Hour', 'Warm the midtones and leave bright highlights softer.', { light: { highlights: -15, brightness: 5 }, color: { temperature: 23, tint: 4, vibrance: 12 } }],
  ['Cool Urban', 'Cool color with clearer midtones and a little less saturation.', { color: { temperature: -18, saturation: -12 }, detail: { clarity: 17, dehaze: 7 } }],
  ['Landscape', 'Lift shaded areas and add clarity in distant detail.', { light: { shadows: 24, highlights: -19 }, color: { vibrance: 24 }, detail: { clarity: 16, dehaze: 12 } }],
  ['Portrait', 'Gentler contrast and texture with a subtle warm shift.', { light: { contrast: -8, shadows: 12 }, color: { temperature: 6, vibrance: 8 }, detail: { texture: -15 } }],
  ['Vintage Film', 'Lifted blacks, warm highlights, grain and a soft vignette.', { light: { blacks: 26, contrast: -12 }, color: { saturation: -20 }, grade: { wheels: { highlights: { hue: 42, amount: 18 } }, ...film(29, -24) } }],
  ['Black and White', 'Monochrome with brighter reds and slightly darker blues.', { light: { contrast: 18 }, grade: { monochrome: true, blackWhite: [25, 14, 0, 0, -5, -19, -10, 0] } }],
  ['Night Photography', 'Bring up dim detail and reduce color and luminance noise.', { light: { exposure: 0.3, shadows: 22, highlights: -18 }, detail: { luminanceNoise: 40, colorNoise: 55 }, color: { saturation: -8 } }],
].map(([name, description, recipe]) => ({ name, description, recipe: normalizeRecipe(recipe) }));

export function stringifyEditingRecipe(recipe, name = '') {
  return JSON.stringify({ format, version: 1, name: name.slice(0, 120), recipe: normalizeRecipe(recipe) }, null, 2);
}

export function readEditingRecipe(text) {
  if (typeof text !== 'string' || text.length > maximumSize) throw new Error('The editing recipe exceeds the supported file size.');
  const doc = JSON.parse(text);
  if (!doc || doc.format !== format || doc.version !== 1 || !doc.recipe || typeof doc.recipe !== 'object'
      || Array.isArray(doc.recipe)) throw new Error('Choose a Forma Photo editing recipe, version 1.');
  const recipe = normalizeRecipe(doc.recipe);
  if (doc.recipe.grade?.lut && !recipe.grade?.lut) throw new Error('The editing recipe contains an invalid LUT.');
  return { name: typeof doc.name === 'string' ? doc.name.slice(0, 120) : '', recipe };
}

export function recipeAtIntensity(source, percent) {
  const strength = Math.max(0, Math.min(1, percent / 100));
  if (strength === 0) return normalizeRecipe();
  const recipe = normalizeRecipe(source);
  if (strength === 1) return recipe;
  for (const [name, fields] of Object.entries(groups)) {
    for (const key of Object.keys(fields)) recipe[name][key] *= strength;
  }
  if (recipe.grade) {
    const grade = normalizeGrade(recipe.grade);
    for (const channel of curveChannels) grade.curves[channel] = grade.curves[channel].map(([x, y]) => [x, x + (y - x) * strength]);
    for (const range of grade.mixer) {
      range.hue *= strength;
      range.saturation *= strength;
      range.lightness *= strength;
    }
    for (const zone of gradeZones) grade.wheels[zone].amount *= strength;
    grade.monochromeAmount *= strength;
    grade.lutAmount *= strength;
    grade.film.vignette *= strength;
    grade.film.grain *= strength;
    recipe.grade = grade;
  }
  if (recipe.geometry) {
    const geometry = normalizeGeometry(recipe.geometry);
    for (const key of ['angle', 'vertical', 'horizontal']) geometry[key] *= strength;
    geometry.crop = geometry.crop.map((value, i) => {
      const edge = i < 2 ? 0 : 1;
      return edge + (value - edge) * strength;
    });
    recipe.geometry = geometry;
  }
  for (const mask of recipe.masks ?? []) mask.opacity *= strength;
  if (recipe.native) {
    for (const field of ['exposure', 'temperature', 'tint', 'optics', 'colorNoise', 'luminanceNoise']) {
      if (recipe.native[field] != null) recipe.native[field] *= strength;
    }
  }
  return recipe;
}

export function customPresets() {
  try {
    const files = JSON.parse(localStorage.getItem(presetKey) ?? '[]');
    return Array.isArray(files) ? files.slice(0, 24).map(readEditingRecipe) : [];
  } catch { return []; }
}

export function storeCustomPreset(name, recipe) {
  const labels = customPresets().filter(item => item.name !== name);
  if (labels.length >= 24) throw new Error('Use a different name after removing a custom preset, or export this recipe to a file.');
  const items = [{ name, recipe }, ...labels].map(item => stringifyEditingRecipe(item.recipe, item.name));
  localStorage.setItem(presetKey, JSON.stringify(items));
}

export function removeCustomPreset(name) {
  const items = customPresets().filter(item => item.name !== name);
  localStorage.setItem(presetKey, JSON.stringify(items.map(item => stringifyEditingRecipe(item.recipe, item.name))));
}

export const copyDevelopRecipe = recipe => localStorage.setItem(clipboardKey, stringifyEditingRecipe(recipe));
export const pasteDevelopRecipe = () => readEditingRecipe(localStorage.getItem(clipboardKey)).recipe;
