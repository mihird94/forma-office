import { Zip, ZipPassThrough } from 'fflate';
import { trimToDevelopCrop } from './develop-geometry.js';
import { renderDeveloped } from './develop-render.js';

export async function renderBatch(files, recipe, decode, notify) {
  const chunks = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    chunks.push(chunk);
  });
  const names = new Set();
  const failures = [];
  for (const [i, file] of files.entries()) {
    notify(`Exporting ${i + 1} of ${files.length} · ${file.name}`);
    let output = document.createElement('canvas');
    try {
      const source = await decode(file);
      if (source.naturalWidth * source.naturalHeight > 100_000_000) throw new Error('image exceeds the canvas limit');
      const activeRecipe = typeof recipe === 'function' ? recipe(file) : recipe;
      renderDeveloped(output, source, activeRecipe);
      output = trimToDevelopCrop(output, activeRecipe?.geometry);
      const blob = await new Promise(resolve => output.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG encoding failed');
      const base = (file.name.replace(/\.[^.]+$/, '') || 'Photo').replace(/[\\/:]/g, '_');
      let filename = base + '.png', suffix = 2;
      while (names.has(filename.toLowerCase())) filename = base + '-' + suffix++ + '.png';
      names.add(filename.toLowerCase());
      const entry = new ZipPassThrough(filename);
      zip.add(entry);
      entry.push(new Uint8Array(await blob.arrayBuffer()), true);
    } catch (error) {
      failures.push(`${file.name} · ${error.message}`);
    } finally {
      output.width = output.height = 1;
    }
  }
  if (!names.size) throw new Error(failures[0] ?? 'Choose photos for batch export.');
  if (failures.length) {
    const entry = new ZipPassThrough('skipped-photos.txt');
    zip.add(entry);
    entry.push(new TextEncoder().encode(failures.join('\n')), true);
  }
  zip.end();
  return { blob: new Blob(chunks, { type: 'application/zip' }), count: names.size, skipped: failures.length };
}
