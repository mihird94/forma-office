import { cropIsActive, cropRatios, estimateHorizon, fitCropRatio, normalizeGeometry } from './develop-geometry.js';
import { bounded, button, field, section, select, stagePoint, toggle, toolbar } from './develop-widgets.js';

export function installGeometryControls(container, access) {
  const group = section(container, 'Geometry');
  const edit = (change, commit = true) => access.edit(recipe => {
    recipe.geometry = normalizeGeometry(recipe.geometry);
    change(recipe.geometry);
  }, commit);
  const active = () => normalizeGeometry(access.recipe().geometry);
  const enable = toggle(group, 'Enable geometry', value => edit(geometry => { geometry.enabled = value; }));
  const controls = [];
  for (const [key, title, max, step] of [
    ['angle', 'Straighten', 45, 0.05], ['vertical', 'Vertical perspective', 75, 1],
    ['horizontal', 'Horizontal perspective', 75, 1],
  ]) {
    const widget = field(group, title, { min: -max, max, step }, (value, commit) =>
      edit(geometry => { geometry[key] = value; }, commit));
    controls.push((geometry, disabled) => widget.sync(geometry[key], disabled));
  }

  const straighten = button(toolbar(group), 'Suggest horizon', () => {
    const source = access.original();
    const pixels = source.getContext('2d').getImageData(0, 0, source.width, source.height);
    const suggestion = estimateHorizon(pixels.data, pixels.width, pixels.height);
    if (suggestion === null) return access.status('No clear horizon was found.');
    edit(geometry => { geometry.angle = suggestion; });
    access.status(`Horizon correction applied · ${suggestion.toFixed(2)}°`);
  });

  let guides = 'none';
  const overlayChoice = select(group, 'Composition guides', [
    ['none', 'No guides'], ['thirds', 'Rule of thirds'], ['golden', 'Golden ratio'], ['center', 'Center crosshair'],
  ], value => { guides = value; access.repaint(); });
  const ratio = select(group, 'Crop aspect ratio', [['free', 'Free crop'], ...Object.keys(cropRatios).map(key => [key, key])], value => {
    if (value === 'free') return;
    const source = access.original();
    edit(geometry => { geometry.crop = fitCropRatio(cropRatios[value], source.width, source.height); });
  });

  const cropTools = toolbar(group);
  const selectCrop = button(cropTools, 'Draw crop', () => {
    const turningOn = access.mode() !== 'crop';
    access.setMode(turningOn ? 'crop' : '');
    access.status(turningOn ? 'Drag across the photo to frame the crop.' : '');
    access.repaint();
  });
  const resetCrop = button(cropTools, 'Reset geometry', () => access.edit(next => { delete next.geometry; }));
  selectCrop.setAttribute('aria-pressed', 'false');
  let start;
  let original;
  function drawCrop(event, commit) {
    const current = stagePoint(event, access.stage);
    let x0 = Math.min(start[0], current[0]), x1 = Math.max(start[0], current[0]);
    let y0 = Math.min(start[1], current[1]), y1 = Math.max(start[1], current[1]);
    const aspect = cropRatios[ratio.value];
    if (aspect) {
      const source = access.original();
      const target = aspect * source.height / source.width;
      if ((x1 - x0) > target * (y1 - y0)) x1 = x0 + target * (y1 - y0);
      else y1 = y0 + (x1 - x0) / target;
    }
    if (x1 - x0 < 0.02 || y1 - y0 < 0.02) {
      if (commit) edit(geometry => { geometry.crop = original; });
      return;
    }
    edit(geometry => { geometry.crop = [x0, y0, x1, y1]; }, commit);
  }

  access.stage.addEventListener('pointerdown', event => {
    if (access.mode() !== 'crop') return;
    start = stagePoint(event, access.stage);
    original = [...active().crop];
    access.stage.setPointerCapture(event.pointerId);
  });
  access.stage.addEventListener('pointermove', event => { if (start) drawCrop(event, false); });
  access.stage.addEventListener('pointerup', event => {
    if (!start) return;
    drawCrop(event, true);
    start = undefined;
    access.setMode('');
    access.repaint();
  });
  access.stage.addEventListener('pointercancel', () => { start = undefined; access.cancel(); });

  return {
    sync(recipe, available) {
      const geometry = normalizeGeometry(recipe.geometry);
      const disabled = !available || !geometry.enabled;
      enable.checked = geometry.enabled;
      enable.disabled = !available;
      for (const update of controls) update(geometry, disabled);
      straighten.disabled = overlayChoice.disabled = selectCrop.disabled = ratio.disabled = disabled;
      resetCrop.disabled = !available;
      selectCrop.setAttribute('aria-pressed', String(access.mode() === 'crop'));
      if (ratio.value !== 'free' && !cropIsActive(geometry.crop)) ratio.value = 'Original';
    },
    overlay(ctx, width, height, recipe) {
      if (guides === 'none' && access.mode() !== 'crop') return;
      const geometry = normalizeGeometry(recipe?.geometry);
      if (!geometry.enabled) return;
      const [l, t, r, b] = geometry.crop;
      const draw = guides === 'thirds' ? [1 / 3, 2 / 3] : guides === 'golden'
        ? [(3 - Math.sqrt(5)) / 2, (Math.sqrt(5) - 1) / 2] : guides === 'center' ? [0.5] : [];
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.8)';
      ctx.shadowColor = '#000';
      ctx.shadowBlur = 2;
      ctx.lineWidth = Math.max(1, width / 800);
      ctx.strokeRect(l * width, t * height, (r - l) * width, (b - t) * height);
      ctx.beginPath();
      for (const mark of draw) {
        const x = (l + (r - l) * mark) * width, y = (t + (b - t) * mark) * height;
        ctx.moveTo(x, t * height); ctx.lineTo(x, b * height);
        ctx.moveTo(l * width, y); ctx.lineTo(r * width, y);
      }
      ctx.stroke();
      ctx.restore();
    },
  };
}
