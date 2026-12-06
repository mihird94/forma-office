import { describe, expect, it } from 'vitest';
import { adaptPhoto, analyzePhoto, matchPhoto } from '../../photo/develop-analysis.js';
import { createCurveTable, createGradeAdjuster, normalizeGrade, parseCube } from '../../photo/develop-grade.js';
import { estimateHorizon, fitCropRatio, perspectiveMap, pixelCrop } from '../../photo/develop-geometry.js';
import { createMaskSampler, createSelectiveAdjuster } from '../../photo/develop-masks.js';
import { loadOriginalPhotos, saveOriginalPhotos } from '../../photo/develop-native.js';
import { builtInPresets, readEditingRecipe, recipeAtIntensity, stringifyEditingRecipe } from '../../photo/develop-presets.js';
import { hasDevelopSettings, normalizeRecipe } from '../../photo/develop-recipe.js';

describe('Advanced Develop', () => {
  it('interpolates a curve without overshoot and blends a valid 3D LUT', () => {
    const curve = createCurveTable([[0, 0], [0.5, 0.25], [1, 1]]);
    expect(curve[127]).toBeLessThan(66);
    expect(curve.every((y, i) => !i || y >= curve[i - 1])).toBe(true);
    const cube = parseCube('LUT_3D_SIZE 2\n0 0 0\n0 0 0\n0 1 0\n0 1 0\n0 0 1\n0 0 1\n0 1 1\n0 1 1');
    const pixels = new Uint8ClampedArray([160, 60, 103, 99]);
    createGradeAdjuster(normalizeGrade({ lut: cube, lutAmount: 50 }), 1, 1)(pixels);
    expect([...pixels]).toEqual([80, 60, 103, 99]);
    expect(() => parseCube('LUT_3D_SIZE 2\n0 inf 0')).toThrow();
  });

  it('round-trips a portable preset and brings each group to neutral at zero intensity', () => {
    const recipe = builtInPresets.find(item => item.name === 'Black and White').recipe;
    const file = stringifyEditingRecipe(recipe, 'Test BW');
    expect(readEditingRecipe(file)).toEqual({ name: 'Test BW', recipe });
    expect(hasDevelopSettings(recipeAtIntensity(recipe, 0))).toBe(false);
    expect(recipeAtIntensity(recipe, 50).grade.monochromeAmount).toBe(0.5);
    const selective = normalizeRecipe({ masks: [{ type: 'linear', cutout: true }], native: { exposure: 2 } });
    const half = recipeAtIntensity(selective, 50);
    expect(half.native.exposure).toBe(1);
    expect(createMaskSampler(half.masks[0], 10, 10)(0.35, 0.42, 80, 80, 80)).toBe(0.5);
    expect(recipeAtIntensity(selective, 0)).toEqual(normalizeRecipe());
    expect(() => readEditingRecipe('{ "version": 9 }')).toThrow();
  });

  it('retains geometry bounds and finds a tilted horizon in source coordinates', () => {
    expect(pixelCrop(fitCropRatio(1, 320, 200), 320, 200)).toEqual([60, 0, 200, 200]);
    expect(perspectiveMap(0, 0)(0.2, 0.75, 200, 100)).toEqual([40, 75]);
    const [x, y] = perspectiveMap(30, -15)(0.4, 0.5, 200, 100);
    expect(x).toBeGreaterThan(0);
    expect(y).toBeGreaterThan(0);
    const width = 500, height = 240;
    const frame = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      frame.set(y < 80 + x * 0.11 ? [5, 5, 5, 255] : [180, 180, 180, 255], (y * width + x) * 4);
    }
    expect(estimateHorizon(frame, width, height)).toBeCloseTo(-6.25, 1);
  });

  it('applies selective exposure and cutouts independently without changing the source', () => {
    const recipe = normalizeRecipe({ masks: [
      { type: 'linear', light: { exposure: 1 }, origin: [0, 0], target: [1, 0], feather: 0 },
      { type: 'color', hue: 0, tolerance: 20, feather: 0, cutout: true },
    ] });
    const source = new Uint8ClampedArray([80, 80, 80, 255, 80, 80, 80, 255, 90, 20, 20, 255]);
    const developed = source.slice();
    createSelectiveAdjuster(recipe, 3, 1)(developed, source, 0);
    expect([...developed]).toEqual([111, 111, 111, 255, 95, 95, 95, 255, 90, 20, 20, 0]);
    expect(source[11]).toBe(255);
    const luma = normalizeRecipe({ masks: [{ type: 'luminance', low: 0.5, high: 0.8 }] }).masks[0];
    expect(createMaskSampler(luma, 10, 10)(0, 0, 160, 160, 160)).toBe(1);
    expect(createMaskSampler(luma, 10, 10)(0, 0, 10, 10, 10)).toBe(0);
  });

  it('makes editable exposure and reference color suggestions from opaque pixels', () => {
    const photo = (shade, red = 0) => Uint8ClampedArray.from({ length: 1600 },
      (_, i) => [shade + red, shade, shade, 255][i % 4]);
    const dark = analyzePhoto(photo(38), 20);
    const bright = analyzePhoto(photo(170, 20), 20);
    expect(dark.percentile(0.5)).toBe(38);
    expect(adaptPhoto({}, dark, 'exposure').light.exposure).toBeGreaterThan(0);
    expect(matchPhoto({}, dark, bright).grade.curves.master[1][1]).toBeGreaterThan(0.5);
    expect(bright.colors).toHaveLength(1);
  });

  it('preserves original camera bytes separately and deduplicates per duplicated layer', () => {
    const original = { name: 'camera.dng', encoded: 'YWJjZA==' };
    const doc = { layers: [{ id: 1, type: 'image' }, { id: 8, type: 'image' }] };
    saveOriginalPhotos(doc, doc.layers.map(layer => ({ ...layer, _formaSource: original })));
    expect(doc.originalPhotos.assets).toHaveLength(1);
    loadOriginalPhotos(doc);
    expect(doc.layers.map(l => l._formaSource)).toEqual([original, original]);
  });
});
