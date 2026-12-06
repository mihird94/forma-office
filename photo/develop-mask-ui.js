import { applyGeometry } from './develop-geometry.js';
import { createMaskSampler, normalizeMasks, pixelHue, prepareDevelopMasks } from './develop-masks.js';
import { bounded, button, field, section, select, stagePoint, toggle, toolbar } from './develop-widgets.js';

const labels = {
  brush: 'Brush', linear: 'Linear gradient', radial: 'Radial gradient', luminance: 'Luminance range',
  color: 'Color range', subject: 'Subject', person: 'People', faces: 'Faces',
};
const manual = ['brush', 'linear', 'radial', 'luminance', 'color'];

export function installMaskControls(container, access) {
  const group = section(container, 'Selective masks');
  let index = 0;
  let stroke;
  let maskOverlay = false;
  const maskCanvas = document.createElement('canvas');
  let paintedMask, paintedSource, paintedGeometry;
  const value = () => access.recipe().masks?.[index];
  const edit = (operation, commit = true) => access.edit(recipe => {
    const mask = recipe.masks?.[index];
    if (mask) operation(mask);
  }, commit);

  function add(type, settings = {}) {
    access.edit(recipe => {
      const masks = recipe.masks ?? [];
      if (masks.length >= 20) { access.status('This photo already has 20 masks. Remove a mask to add another.'); return; }
      const mask = normalizeMasks([{ type, name: labels[type], ...settings }])[0];
      recipe.masks = [...masks, mask];
      index = recipe.masks.length - 1;
    });
    access.repaint();
  }

  const maskList = select(group, 'Active mask', [], value => { index = Number(value); access.cancel(); });
  const tools = toolbar(group);
  const type = select(tools, 'New mask type', manual.map(key => [key, labels[key]]), () => {});
  const newMask = button(tools, 'Add mask', () => add(type.value));
  const erase = button(tools, 'Delete mask', () => {
    access.setMode('');
    access.edit(recipe => {
      recipe.masks.splice(index, 1);
      index = Math.max(0, index - 1);
    });
  });
  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 90;
  name.setAttribute('aria-label', 'Mask name');
  name.onchange = () => edit(mask => { mask.name = name.value.trim() || labels[mask.type]; });
  group.append(name);

  const enabled = toggle(group, 'Enable mask', checked => edit(mask => { mask.enabled = checked; }));
  const invert = toggle(group, 'Invert mask', checked => edit(mask => { mask.invert = checked; }));
  const cutout = toggle(group, 'Remove pixels in mask', checked => edit(mask => { mask.cutout = checked; }));
  const overlay = toggle(group, 'Show mask overlay', checked => { maskOverlay = checked; paintedMask = undefined; access.repaint(); });
  const paint = button(toolbar(group), 'Draw mask', () => {
    const mode = value()?.type === 'color' ? 'mask-color' : 'mask-shape';
    const next = access.mode() === mode ? '' : mode;
    access.setMode(next);
    access.status(next ? (mode === 'mask-color' ? 'Click a color in the source photo.' : 'Drag on the source photo to draw the mask.') : '');
    access.repaint();
  });
  paint.setAttribute('aria-pressed', 'false');
  const controls = [];
  for (const [key, label, min, max, scale, types] of [
    ['feather', 'Mask feather', 0, 100, 1, null], ['radius', 'Brush radius', 0.5, 40, 100, ['brush']],
    ['low', 'Range minimum', 0, 100, 100, ['luminance']], ['high', 'Range maximum', 0, 100, 100, ['luminance']],
    ['hue', 'Range hue', 0, 359, 1, ['color']], ['tolerance', 'Color tolerance', 4, 180, 1, ['color']],
  ]) {
    const input = field(group, label, { min, max, step: key === 'radius' ? 0.5 : 1 }, (value, commit) =>
      edit(mask => { mask[key] = value / scale; }, commit));
    controls.push((mask, disabled) => {
      const hidden = !!types && !types.includes(mask?.type);
      input.input.closest('.develop-field').hidden = hidden;
      input.sync((mask?.[key] ?? 0) * scale, disabled || hidden);
    });
  }
  const local = section(group, 'Mask adjustments');
  for (const [group, key, label, min, max, step] of [
    ['light', 'exposure', 'Local exposure', -5, 5, 0.05],
    ['light', 'contrast', 'Local contrast', -100, 100, 1],
    ['light', 'highlights', 'Local highlights', -100, 100, 1],
    ['light', 'shadows', 'Local shadows', -100, 100, 1],
    ['color', 'temperature', 'Local temperature', -100, 100, 1],
    ['color', 'saturation', 'Local saturation', -100, 100, 1],
  ]) {
    const input = field(local, label, { min, max, step }, (value, commit) =>
      edit(mask => { mask[group][key] = value; }, commit));
    controls.push((mask, disabled) => input.sync(mask?.[group]?.[key] ?? 0, disabled));
  }

  const native = toolbar(group);
  const detections = [];
  if (access.detectMask) {
    for (const [mode, label, options] of [
      ['subject', 'Select subject', {}], ['person', 'Select people', {}],
      ['faces', 'Select faces', {}], ['subject', 'Remove background', { cutout: true, invert: true }],
    ]) detections.push(button(native, label, async () => {
      const selectedLayer = access.layerKey();
      access.status(`${label}…`);
      try {
        const raster = await access.detectMask(mode, access.original());
        if (selectedLayer !== access.layerKey()) return;
        const settings = options.cutout ? { name: 'Background', ...options } : options;
        const [mask] = normalizeMasks([{ ...settings, type: mode, name: settings.name ?? labels[mode], raster }]);
        if (!mask.raster) throw new Error('The detected mask could not be opened.');
        await prepareDevelopMasks({ masks: [mask] });
        if (selectedLayer !== access.layerKey()) return;
        add(mode, mask);
        access.status(`${label} complete.`);
      } catch (error) { access.status(error.message || String(error)); }
    }));
  }

  access.stage.addEventListener('pointerdown', event => {
    const mask = value();
    if (!mask) return;
    const p = stagePoint(event, access.stage);
    if (access.mode() === 'mask-color') {
      const source = access.original();
      const x = Math.min(source.width - 1, Math.floor(p[0] * source.width));
      const y = Math.min(source.height - 1, Math.floor(p[1] * source.height));
      const [r, g, b] = source.getContext('2d').getImageData(x, y, 1, 1).data;
      edit(item => { item.hue = Math.round(pixelHue(r, g, b)) % 360; });
      access.setMode('');
      access.repaint();
      return;
    }
    if (access.mode() !== 'mask-shape') return;
    stroke = { from: p, points: [p], previous: mask.strokes ?? [], radius: mask.radius, type: mask.type };
    access.stage.setPointerCapture(event.pointerId);
    drawStroke(p, false);
  });

  function drawStroke(point, commit) {
    if (stroke.type === 'brush') {
      const last = stroke.points.at(-1);
      if (stroke.points.length < 800 && Math.hypot(point[0] - last[0], point[1] - last[1]) > 0.002) stroke.points.push(point);
      edit(mask => {
        mask.strokes = [...stroke.previous.slice(-79), { points: stroke.points.slice(), radius: stroke.radius }];
      }, commit);
    } else {
      edit(mask => {
        mask.origin = stroke.from;
        mask.target = point;
      }, commit);
    }
  }
  access.stage.addEventListener('pointermove', event => { if (stroke) drawStroke(stagePoint(event, access.stage), false); });
  access.stage.addEventListener('pointerup', event => {
    if (!stroke) return;
    const brush = stroke.type === 'brush';
    drawStroke(stagePoint(event, access.stage), true);
    stroke = undefined;
    if (!brush) access.setMode('');
  });
  access.stage.addEventListener('pointercancel', () => { if (stroke) { stroke = undefined; access.cancel(); } });

  return {
    sync(recipe, available) {
      const masks = recipe.masks ?? [];
      index = Math.max(0, Math.min(index, masks.length - 1));
      const mask = masks[index];
      const labelsChanged = maskList.options.length !== masks.length ||
        masks.some((item, i) => maskList.options[i].text !== item.name);
      if (labelsChanged) maskList.replaceChildren(...masks.map((item, i) => new Option(item.name, i)));
      maskList.value = index;
      newMask.disabled = type.disabled = !available;
      for (const input of detections) input.disabled = !available;
      const inactive = !available || !mask;
      for (const input of [maskList, erase, name, enabled, invert, cutout, overlay]) input.disabled = inactive;
      if (document.activeElement !== name) name.value = mask?.name ?? '';
      enabled.checked = !!mask?.enabled;
      invert.checked = !!mask?.invert;
      cutout.checked = !!mask?.cutout;
      paint.disabled = inactive || !mask?.enabled || !['brush', 'linear', 'radial', 'color'].includes(mask?.type);
      paint.textContent = mask?.type === 'color' ? 'Sample color' : 'Draw mask';
      paint.setAttribute('aria-pressed', String(access.mode().startsWith('mask-')));
      for (const control of controls) control(mask, inactive || !mask?.enabled);
    },
    overlay(ctx, width, height, recipe) {
      if (!maskOverlay && !access.mode().startsWith('mask-')) return;
      const mask = recipe?.masks?.[index];
      if (!mask?.enabled) return;
      if (paintedMask !== mask || paintedSource !== access.layerKey()?.src || paintedGeometry !== recipe.geometry
          || maskCanvas.width !== width || maskCanvas.height !== height) {
        paintedMask = mask;
        paintedSource = access.layerKey()?.src;
        paintedGeometry = recipe.geometry;
        maskCanvas.width = width;
        maskCanvas.height = height;
        const output = maskCanvas.getContext('2d');
        const source = access.original().getContext('2d').getImageData(0, 0, width, height).data;
        const result = output.createImageData(width, height);
        const sample = createMaskSampler(mask, width, height);
        for (let i = 0; i < source.length; i += 4) {
          if (!source[i + 3]) continue;
          const p = i / 4, x = (p % width + 0.5) / width, y = (Math.floor(p / width) + 0.5) / height;
          const strength = sample(x, y, source[i], source[i + 1], source[i + 2]);
          result.data[i] = 240;
          result.data[i + 1] = 81;
          result.data[i + 2] = 123;
          result.data[i + 3] = strength * 132;
        }
        output.putImageData(result, 0, 0);
        applyGeometry(maskCanvas, recipe.geometry);
      }
      ctx.drawImage(maskCanvas, 0, 0);
    },
  };
}
