import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { decodeProjectArchive, encodeProjectArchive } from '../../photo/project-io.js';

describe('Forma Photo ZIP project archive', () => {
  it('round-trips layers, Develop recipes, and deduplicated originals in compact ZIP format', () => {
    const rawPixels = new Uint8Array(4096).fill(173);
    let binary = '';
    for (const byte of rawPixels) binary += String.fromCharCode(byte);
    const pngBase64 = btoa(binary);
    const dngBase64 = btoa('RAW-CAMERA-BYTES-TEST');

    const doc = {
      info: { width: 64, height: 64, version: '4.14.3', transparent: true },
      layers: [{ id: 1, name: 'Photo', type: 'image' }],
      data: [{ id: 1, data: `data:image/png;base64,${pngBase64}` }],
      develop: { version: 1, layers: { 1: { light: { enabled: true, exposure: 0.75 } } } },
      originalPhotos: {
        version: 1,
        assets: [{ name: 'shot.dng', encoded: dngBase64 }],
        layers: { 1: 0 },
      },
    };

    const jsonLength = JSON.stringify(doc).length;
    const archive = encodeProjectArchive(doc);
    expect(Array.from(archive.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(archive.length).toBeLessThan(jsonLength);

    const decoded = decodeProjectArchive(archive);
    expect(decoded.info).toEqual(doc.info);
    expect(decoded.layers).toEqual(doc.layers);
    expect(decoded.develop).toEqual(doc.develop);
    expect(decoded.data).toEqual(doc.data);
    expect(decoded.originalPhotos).toEqual(doc.originalPhotos);
  });

  it('still opens legacy plain-JSON .fphoto projects', () => {
    const legacy = {
      info: { width: 10, height: 10 },
      layers: [{ id: 2, name: 'Legacy', type: 'image' }],
      data: [{ id: 2, data: 'data:image/png;base64,AAAA' }],
    };
    const decoded = decodeProjectArchive(strToU8(JSON.stringify(legacy)));
    expect(decoded).toEqual(legacy);
  });

  it('rejects malformed or missing archive assets', () => {
    const brokenZip = zipSync({
      'project.json': strToU8(JSON.stringify({
        info: { width: 4, height: 4 },
        layers: [{ id: 1, type: 'image' }],
        data: [{ id: 1, $asset: 'layers/missing.png', mime: 'image/png' }],
      })),
    });
    expect(() => decodeProjectArchive(brokenZip)).toThrow(/missing/i);

    const traversalZip = zipSync({
      'project.json': strToU8(JSON.stringify({
        info: { width: 4, height: 4 },
        layers: [{ id: 1, type: 'image' }],
        data: [{ id: 1, $asset: '../secret.png', mime: 'image/png' }],
      })),
    });
    expect(() => decodeProjectArchive(traversalZip)).toThrow(/invalid/i);
  });
});
