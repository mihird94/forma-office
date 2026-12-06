import { describe, expect, it } from 'vitest';
import { applySpotHeal, normalizeSpots, pickHealSource } from '../../photo/develop-heal.js';

describe('Forma Photo non-destructive Spot Heal', () => {
  it('sanitizes bounds and caps spot count', () => {
    const normalized = normalizeSpots([
      { x: -1, y: 2, sx: 0.4, sy: 0.6, radius: 5, feather: 140 },
    ]);
    expect(normalized).toEqual([{ x: 0, y: 1, sx: 0.4, sy: 0.6, radius: 0.15, feather: 100 }]);
  });

  it('picks a clean neighbor automatically and seamlessly heals a dark blemish', () => {
    const width = 40, height = 40;
    const pixels = new Uint8ClampedArray(width * height * 4);
    const paint = (data) => {
      for (let y = 0; y < height; y++) {
        const shade = Math.round(110 + y * 2);
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const blemish = Math.hypot(x - 20, y - 20) <= 2.2;
          data[i] = blemish ? 18 : shade;
          data[i + 1] = blemish ? 18 : shade;
          data[i + 2] = blemish ? 18 : shade;
          data[i + 3] = 255;
        }
      }
    };
    paint(pixels);
    const [sx, sy] = pickHealSource(pixels, width, height, 0.5, 0.5, 0.08);
    expect(Math.hypot(sx - 0.5, sy - 0.5)).toBeGreaterThan(0.1);

    const mockImageData = { data: pixels, width, height };
    const mockCanvas = {
      width,
      height,
      getContext: () => ({
        getImageData(rx, ry, rw, rh) {
          const out = new Uint8ClampedArray(rw * rh * 4);
          for (let row = 0; row < rh; row++) {
            const srcStart = ((ry + row) * width + rx) * 4;
            out.set(mockImageData.data.subarray(srcStart, srcStart + rw * 4), row * rw * 4);
          }
          return { data: out, width: rw, height: rh };
        },
        putImageData(imgData, rx, ry) {
          for (let row = 0; row < imgData.height; row++) {
            const dstStart = ((ry + row) * width + rx) * 4;
            mockImageData.data.set(imgData.data.subarray(row * imgData.width * 4, (row + 1) * imgData.width * 4), dstStart);
          }
        },
      }),
    };

    applySpotHeal(mockCanvas, [{ x: 0.5, y: 0.5, sx, sy, radius: 0.08, feather: 50 }]);
    const center = (20 * width + 20) * 4;
    expect(mockImageData.data[center]).toBeGreaterThan(135);
    expect(mockImageData.data[center]).toBeLessThan(165);
  });
});
