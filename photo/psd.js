// Forma Photo uses raster PSD layers for interchange. Keep native text, shapes and
// brush data in the .fphoto document. Never overwrite the imported Photoshop file.
import { readPsd, writePsd } from 'ag-psd';

const blendModes = new Set(['normal', 'darken', 'multiply', 'color burn', 'lighten', 'screen',
  'color dodge', 'overlay', 'soft light', 'hard light', 'difference', 'exclusion',
  'hue', 'saturation', 'color', 'luminosity']);

export function imageProject(width, height, items) {
  return {
    info: { width, height, version: '4.14.3', layer_active: items.length },
    layers: items.map(({ name, canvas, x = 0, y = 0, visible = true, opacity = 100,
      composition = 'source-over' }, i) => ({
      id: i + 1, order: i + 1, name, type: 'image', x, y, visible, opacity, composition,
      width: canvas.width, height: canvas.height, width_original: canvas.width, height_original: canvas.height,
    })),
    data: items.map(({ canvas }, i) => ({ id: i + 1, data: canvas.toDataURL('image/png') })),
  };
}

export function openPsd(bytes) {
  const psd = readPsd(bytes, { skipThumbnail: true });
  const layers = psd.children ?? [];
  const supported = layers.length && layers.every(layer => layer.canvas && !layer.children &&
    !layer.mask && !layer.vectorMask && !layer.adjustment && !layer.effects && !layer.clipping &&
    (layer.fillOpacity ?? 1) === 1 && blendModes.has(layer.blendMode ?? 'normal'));
  if (!supported) {
    if (!psd.canvas) throw new Error('This PSD needs a merged compatibility image. Save it with Maximize Compatibility enabled.');
    return { project: imageProject(psd.width, psd.height, [{ name: 'PSD composite', canvas: psd.canvas }]),
      note: 'Opened the merged PSD image. This file uses unsupported layer features.' };
  }
  const items = layers.map(layer => ({
    name: layer.name || 'Layer', canvas: layer.canvas, x: layer.left, y: layer.top,
    visible: !layer.hidden, opacity: (layer.opacity ?? 1) * 100,
    composition: !layer.blendMode || layer.blendMode === 'normal' ? 'source-over' : layer.blendMode.replaceAll(' ', '-'),
  }));
  return { project: imageProject(psd.width, psd.height, items), note: 'Opened PSD as pixel layers.' };
}

export function exportPsd(engine, composite) {
  const { width, height } = composite;
  const children = engine.get_sorted_layers().reverse().filter(layer => layer.type).map(layer => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    engine.render_object(canvas.getContext('2d'), { ...layer, visible: true });
    const clipping = layer.composition === 'source-atop';
    const blendMode = clipping || layer.composition === 'source-over' ? 'normal' : layer.composition.replaceAll('-', ' ');
    if (!blendModes.has(blendMode)) throw new Error('This composition mode cannot be exported as PSD. Save a Forma project or export a PNG.');
    return { name: layer.name, canvas, hidden: !layer.visible, opacity: layer.opacity / 100, blendMode, clipping };
  });
  if (!window.AppConfig.TRANSPARENCY) {
    const background = document.createElement('canvas');
    background.width = width;
    background.height = height;
    const ctx = background.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    children.unshift({ name: 'Background', canvas: background, opacity: 1, blendMode: 'normal' });
  }
  return new Blob([writePsd({ width, height, children, canvas: composite }, { trimImageData: true, noBackground: true })],
    { type: 'image/vnd.adobe.photoshop' });
}
