import { describe, expect, it } from 'vitest';
import { createDetailAdjuster } from '../../photo/develop-detail.js';
import { hasDevelopSettings, normalizeRecipe } from '../../photo/develop-recipe.js';

const width = 31;
const height = 49;
function pixels(sample) {
  const out = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < out.length / 4; i++) out.set(sample(i % width, Math.floor(i / width)), 4 * i);
  return out;
}
const index = (x, y) => (y * width + x) * 4;

describe('Develop Detail', () => {
  it('keeps older recipes neutral and retains settings under group bypass', () => {
    expect(createDetailAdjuster({ light: {} }, width, height)).toBeNull();
    const recipe = normalizeRecipe({ detail: { enabled: false, sharpness: 60 } });
    expect(createDetailAdjuster(recipe, width, height)).toBeNull();
    expect(hasDevelopSettings(recipe, true)).toBe(true);
  });

  it('reduces luminance speckle and sharpens an edge without changing alpha', () => {
    const point = index(15, 15);
    const noise = pixels((x, y) => x === 15 && y === 15 ? [134, 134, 134, 255] : [120, 120, 120, 255]);
    createDetailAdjuster(normalizeRecipe({ detail: { luminanceNoise: 100 } }), width, height).apply(noise, height, 0, height);
    expect(noise[point]).toBeLessThan(128);
    expect(noise[point + 3]).toBe(255);

    const edge = pixels(x => x < 15 ? [100, 100, 100, 255] : [140, 140, 140, 255]);
    createDetailAdjuster(normalizeRecipe({ detail: { sharpness: 100 } }), width, height).apply(edge, height, 0, height);
    expect(edge[point]).toBeGreaterThan(150);
  });

  it('uses only visible pixels near a transparent edge', () => {
    const input = pixels(x => x < 15 ? [0, 0, 0, 0] : [160, 160, 160, 255]);
    createDetailAdjuster(normalizeRecipe({ detail: { sharpness: 100, texture: 80, clarity: 90 } }), width, height)
      .apply(input, height, 0, height);
    expect(Array.from(input.slice(index(15, 0), index(15, 0) + 4))).toEqual([160, 160, 160, 255]);
  });

  it('matches a full-frame render at band boundaries', () => {
    const input = pixels((x, y) => [30 + ((x * 43 + y * 7) % 140), 80, 110, 255]);
    const adjust = createDetailAdjuster(normalizeRecipe({ detail: { sharpness: 52, clarity: -65, colorNoise: 43 } }), width, height);
    const full = input.slice();
    adjust.apply(full, height, 0, height);
    const split = new Uint8ClampedArray(input.length);
    for (let start = 0; start < height; start += 12) {
      const end = Math.min(height, start + 12);
      const from = Math.max(0, start - adjust.radius);
      const to = Math.min(height, end + adjust.radius);
      const tile = input.slice(index(0, from), index(0, to));
      adjust.apply(tile, to - from, start - from, end - from);
      split.set(tile.subarray(index(0, start - from), index(0, end - from)), index(0, start));
    }
    expect(split).toEqual(full);
  });
});
