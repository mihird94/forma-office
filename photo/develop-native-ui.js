import { normalizeNativeSettings } from './develop-native.js';
import { gradeIsActive, gradeZones } from './develop-grade.js';
import { rasterizeMaskDataUrl } from './develop-masks.js';
import { geometryIsActive } from './develop-geometry.js';
import { button, field, section, select, titleCase, toggle, toolbar } from './develop-widgets.js';

const defaultSettings = normalizeNativeSettings();

const metadataHelp = {
  Camera: 'The camera model that recorded the photo.',
  Lens: 'The lens recorded by the camera.',
  'Focal length': 'The optical focal length in millimeters.',
  Aperture: 'The f-number describing the lens opening.',
  Shutter: 'How long the sensor collected light.',
  ISO: 'The camera sensitivity setting for the exposure.',
  'Exposure compensation': 'The EV bias requested when capturing the photo.',
  Captured: 'The capture time recorded by the camera.',
  'Color profile': 'The original embedded color space.',
  'Component depth': 'Bits per component reported by the decoder.',
  Resolution: 'Original file dimensions in pixels.',
  Location: 'GPS coordinates from the original. Excluded by default when exporting.',
};

export function installNativePhotoControls(container, access) {
  if (!access.native) return () => {};
  const group = section(container, 'RAW, optics and metadata');
  const hint = document.createElement('p');
  hint.className = 'develop-diagnostics';
  hint.textContent = '16-bit & HDR export processes the preserved original in linear Display P3 with Develop Light, Color, Detail, Curves, LUTs, Masks & Crop.';
  group.append(hint);
  const sourceLabel = document.createElement('output');
  sourceLabel.className = 'develop-diagnostics';
  group.append(sourceLabel);
  const exportScopeNote = document.createElement('p');
  exportScopeNote.className = 'develop-diagnostics';
  exportScopeNote.hidden = true;
  group.append(exportScopeNote);
  const metadata = document.createElement('dl');
  metadata.className = 'develop-metadata';
  group.append(metadata);
  let source;
  let info;
  let sequence = 0;
  let previewPending;
  let lastPreview = '';
  let includeDevelop = true;
  let autoExpandedRawFor;
  const settings = () => access.recipe().native ?? defaultSettings;
  const stripDataUrl = url => {
    const match = /^data:[^,]*;base64,(.+)$/.exec(url || '');
    return match ? match[1] : undefined;
  };
  const nativeDevelopPayload = recipe => {
    if (!includeDevelop) return undefined;
    const sourceCanvas = access.original?.();
    const masks = (recipe.masks ?? [])
      .filter(mask => mask.enabled && mask.opacity > 0)
      .map(mask => {
        const rasterBase64 = stripDataUrl(rasterizeMaskDataUrl(mask, sourceCanvas));
        return rasterBase64 ? {
          enabled: mask.enabled,
          invert: mask.invert,
          cutout: mask.cutout,
          opacity: mask.opacity,
          rasterBase64,
          light: mask.light,
          color: mask.color,
        } : null;
      })
      .filter(Boolean);
    return {
      light: recipe.light,
      color: recipe.color,
      detail: recipe.detail,
      grade: recipe.grade,
      geometry: recipe.geometry,
      masks: masks.length ? masks : undefined,
    };
  };
  const change = (operation, apply = true) => access.edit(recipe => {
    recipe.native = normalizeNativeSettings(recipe.native);
    operation(recipe.native);
  }, apply);

  const widgets = [];
  for (const [key, label, min, max, step, scale, rawOnly] of [
    ['exposure', 'Source exposure', -5, 5, 0.05, 1, false],
    ['temperature', 'Source temperature shift', -3000, 3000, 25, 1, false],
    ['tint', 'Source tint shift', -100, 100, 1, 1, false],
    ['optics', 'Manual lens distortion', -100, 100, 1, 100, false],
    ['luminanceNoise', 'RAW luminance noise', 0, 100, 1, 100, true],
    ['colorNoise', 'RAW color noise', 0, 100, 1, 100, true],
  ]) {
    const widget = field(group, label, { min, max, step }, (value, apply) => change(current => { current[key] = value / scale; }, apply));
    widgets.push((current, disabled) => {
      widget.input.closest('.develop-field').hidden = rawOnly && !info?.raw;
      widget.sync((current[key] ?? 0) * scale, disabled || (rawOnly && !info?.raw));
    });
  }
  const lens = toggle(group, 'Use camera lens correction', value => change(current => { current.lensCorrection = value; }));
  const recovery = toggle(group, 'RAW highlight recovery', value => change(current => { current.highlightRecovery = value; }));
  const profiles = select(group, 'Output color profile', [['source', 'Original ICC profile'], ['p3', 'Display P3'], ['srgb', 'sRGB']], value =>
    change(current => { current.profile = value; }));
  const formats = select(group, 'Native output format', [
    ['tiff16', '16-bit TIFF'], ['png16', '16-bit PNG'], ['jpeg', 'JPEG'], ['hdr', '10-bit HDR HEIC (HLG)'],
  ], value => change(current => { current.format = value; }));
  const strip = toggle(group, 'Remove camera and capture metadata', value => change(current => { current.stripMetadata = value; }));
  const removeLocation = toggle(group, 'Remove location', value => change(current => { current.removeLocation = value; }));
  const includeDevelopToggle = toggle(group, 'Include Develop edits (Light, Color, Curves, LUTs, Detail, Masks & Crop)', value => {
    includeDevelop = value;
    lastPreview = '';
    if (access.mode() === 'native-photo') queuePreview(settings());
  });
  includeDevelopToggle.checked = true;
  const tools = toolbar(group);
  const preview = button(tools, 'Preview original', () => {
    if (access.mode() === 'native-photo') {
      access.clearNativePreview();
      return;
    }
    access.setMode('native-photo');
    queuePreview(settings(), access.recipe());
  });
  preview.setAttribute('aria-pressed', 'false');

  const compose = button(tools, 'Add rendered layer', async () => {
    const target = source;
    access.status('Rendering a layer from the original…');
    try {
      const pixels = await access.native.render(target, settings(), 'compose');
      if (target !== source) return;
      await access.addLayer(pixels, (target.name.replace(/\.[^.]+$/, '') || 'Photo') + ' · Developed');
      access.clearNativePreview();
      access.status('Added the rendered source as a new Compose layer.');
    } catch (error) { access.status(error.message || String(error)); }
  });
  const exportSource = button(tools, 'Export native photo…', async () => {
    const target = source;
    if (!target) return;
    const current = settings();
    const dev = nativeDevelopPayload(access.recipe());
    access.status('Rendering the full-resolution original…');
    try {
      const saved = await access.native.export(target, current, dev);
      access.status(saved ? 'Native photo exported.' : '');
    } catch (error) { access.status(error.message || String(error)); }
  });
  const reset = button(tools, 'Reset native settings', () => access.edit(recipe => { delete recipe.native; }));

  function queuePreview(settings, recipe = access.recipe()) {
    if (!info || access.mode() !== 'native-photo') return;
    const dev = nativeDevelopPayload(recipe);
    const key = JSON.stringify({ settings, dev });
    if (key === lastPreview) return;
    lastPreview = key;
    const revision = ++sequence;
    const target = source;
    clearTimeout(previewPending);
    previewPending = setTimeout(async () => {
      try {
        const pixels = await access.native.render(target, settings, 'preview', dev);
        if (revision !== sequence || target !== source || access.mode() !== 'native-photo') return;
        access.showNativePreview(pixels);
      } catch (error) {
        if (revision !== sequence) return;
        access.clearNativePreview();
        access.status(error.message || String(error));
      }
    }, 160);
  }

  function paintMetadata(info) {
    const rows = [];
    for (const [key, value] of Object.entries(info?.metadata ?? {})) {
      const term = document.createElement('dt'), description = document.createElement('dd');
      term.textContent = key;
      term.title = metadataHelp[key] ?? titleCase(key);
      description.textContent = value;
      rows.push(term, description);
    }
    metadata.replaceChildren(...rows);
  }

  group.addEventListener('toggle', () => {
    access.refresh();
    if (!group.open && access.mode() === 'native-photo') access.clearNativePreview();
  });
  return function sync(recipe, available) {
    const current = recipe.native ?? defaultSettings;
    const activeSource = available ? access.source() : undefined;
    if (activeSource && autoExpandedRawFor !== activeSource && /\.(dng|cr2|cr3|nef|nrw|arw|raf|rw2|orf|pef|srw|iiq|3fr|dcr|erf|mos|mrw|raw|rwl|sr2|x3f)$/i.test(activeSource.name || '')) {
      autoExpandedRawFor = activeSource;
      group.open = true;
    }
    const asset = available && group.open ? activeSource : undefined;
    if (asset !== source) {
      source = asset;
      info = undefined;
      lastPreview = '';
      sequence++;
      paintMetadata();
      sourceLabel.textContent = source ? 'Reading original photo…' : '';
      if (source) {
        access.native.info(source).then(result => {
          if (source !== asset) return;
          info = result;
          sourceLabel.textContent = result.raw ? 'Camera RAW original' : 'Original image';
          paintMetadata(result);
          access.refresh();
        }).catch(error => { if (source === asset) sourceLabel.textContent = error.message || String(error); });
      }
    }
    const grade = recipe.grade;
    const hasJsOnlyEffects = Boolean(
      (gradeIsActive(grade) && (
        grade.mixer?.some(m => m.hue || m.saturation || m.lightness) ||
        gradeZones.some(z => grade.wheels?.[z]?.amount) ||
        grade.film?.grain > 0
      )) ||
      (geometryIsActive(recipe.geometry) && (recipe.geometry.vertical || recipe.geometry.horizontal)) ||
      recipe.spots?.length > 0
    );
    exportScopeNote.hidden = !available || !hasJsOnlyEffects;
    if (!exportScopeNote.hidden) {
      exportScopeNote.textContent = '16-bit/HDR export skips HSL mixer, Color Wheels, perspective keystone, film grain, and spot heal — use Export PNG or PSD to bake those.';
    }
    const disabled = !info || !source;
    for (const update of widgets) update(current, disabled);
    lens.closest('label').hidden = !info?.lensCorrection;
    lens.checked = current.lensCorrection;
    recovery.closest('label').hidden = !info?.highlightRecovery;
    recovery.checked = current.highlightRecovery;
    strip.checked = current.stripMetadata;
    removeLocation.checked = current.removeLocation;
    includeDevelopToggle.checked = includeDevelop;
    for (const element of [profiles, formats, lens, recovery, strip, removeLocation, includeDevelopToggle, preview, compose, exportSource, reset]) {
      element.disabled = disabled;
    }
    profiles.disabled ||= current.format === 'hdr';
    removeLocation.disabled ||= current.stripMetadata;
    formats.querySelector('option[value="hdr"]').disabled = !info?.hdrAvailable;
    formats.value = current.format;
    profiles.value = current.profile;
    preview.setAttribute('aria-pressed', String(access.mode() === 'native-photo'));
    if (access.mode() === 'native-photo') queuePreview(current, recipe);
    else lastPreview = '';
  };
}
