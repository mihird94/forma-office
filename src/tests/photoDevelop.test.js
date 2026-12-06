import { describe, expect, it } from 'vitest';
import { createPixelAdjuster, estimateWhiteBalance, hasDevelopSettings, normalizeRecipe } from '../../photo/develop-recipe.js';
import { loadDevelopRecipes, saveDevelopRecipes } from '../../photo/develop-composite.js';

describe('Forma Photo Develop recipes', () => {
  it('uses a neutral baseline and sanitizes saved bounds', () => {
    expect(createPixelAdjuster(normalizeRecipe())).toBeNull();
    const recipe = normalizeRecipe({ light: { exposure: 50, highlights: '100' }, color: { tint: -102 } });
    expect(recipe.light.exposure).toBe(5);
    expect(recipe.light.highlights).toBe(0);
    expect(recipe.color.tint).toBe(-100);
  });

  it('applies one EV in linear light and preserves transparency', () => {
    const pixels = new Uint8ClampedArray([128, 128, 128, 128, 26, 89, 192, 0]);
    createPixelAdjuster(normalizeRecipe({ light: { exposure: 1 } }))(pixels);
    expect(Array.from(pixels)).toEqual([176, 176, 176, 128, 26, 89, 192, 0]);
  });

  it('bypasses groups without clearing the saved settings', () => {
    const bypass = normalizeRecipe({ light: { enabled: false, exposure: 2 } });
    expect(createPixelAdjuster(bypass)).toBeNull();
    expect(hasDevelopSettings(bypass, true)).toBe(true);
  });

  it('neutralizes a sampled cast and rejects clipped or saturated auto samples', () => {
    const pixels = Uint8ClampedArray.from({ length: 400 }, (_, i) => [110, 128, 148, 255][i % 4]);
    const settings = estimateWhiteBalance(pixels, true);
    expect(settings.temperature).toBeGreaterThan(0);
    const sample = pixels.slice(0, 4);
    createPixelAdjuster(normalizeRecipe({ color: settings }))(sample);
    expect(Math.max(...sample.slice(0, 3)) - Math.min(...sample.slice(0, 3))).toBeLessThan(3);
    const strongCast = Uint8ClampedArray.from({ length: 400 }, (_, i) => [104, 128, 155, 255][i % 4]);
    expect(estimateWhiteBalance(strongCast, true).temperature).toBe(100);
    expect(estimateWhiteBalance(new Uint8ClampedArray([255, 255, 255, 255]))).toBeNull();
    expect(estimateWhiteBalance(Uint8ClampedArray.from({ length: 400 }, (_, i) => [160, 35, 35, 255][i % 4]), true)).toBeNull();
  });

  it('saves recipes by layer ID alongside unchanged editable source data', () => {
    const source = { info: { width: 8, height: 8 }, layers: [{ id: 4, type: 'image' }, { id: 6, type: 'text' }], data: [{ id: 4, data: 'original pixels' }] };
    loadDevelopRecipes(source);
    const recipe = normalizeRecipe({ color: { temperature: 22 } });
    saveDevelopRecipes(source, [{ id: 4, type: 'image', _formaDevelop: recipe }]);
    const reopened = JSON.parse(JSON.stringify(source));
    loadDevelopRecipes(reopened);
    expect(reopened.layers[0]._formaDevelop).toEqual(recipe);
    expect(reopened.layers[1]._formaDevelop).toBeUndefined();
    expect(reopened.data).toEqual([{ id: 4, data: 'original pixels' }]);
    expect(() => loadDevelopRecipes({ ...reopened, develop: { version: 2, layers: {} } })).toThrow('Unsupported Develop');
  });
});
