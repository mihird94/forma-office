import { estimateWhiteBalance, groups, normalizeRecipe } from './develop-recipe.js';
import { adaptPhoto, analyzePhoto } from './develop-analysis.js';
import { copyImage } from './develop-render.js';
import { previewRenderer } from './develop-preview.js';
import { installGradingControls } from './develop-grading-ui.js';
import { installGeometryControls } from './develop-geometry-ui.js';
import { installPresetControls } from './develop-preset-ui.js';
import { installAssistControls } from './develop-assist-ui.js';
import { installHealControls } from './develop-heal-ui.js';
import { installMaskControls } from './develop-mask-ui.js';
import { normalizeMasks, prepareDevelopMasks } from './develop-masks.js';
import { installNativePhotoControls } from './develop-native-ui.js';
import { originalPhoto } from './develop-native.js';

const byId = id => document.getElementById(id);
const names = { light: 'Light', color: 'Color', detail: 'Detail' };
const previewSize = 1200;

function paintHistogram(canvas, bins) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);
  const peak = Math.max(1, ...bins.flatMap(channel => Array.from(channel)));
  for (const [channel, color] of ['#e8858d', '#85ce9c', '#8caff6', '#dce4f2'].entries()) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    for (const [i, count] of (bins[channel] ?? []).entries()) {
      const y = height - 1 - (height - 4) * Math.sqrt(count / peak);
      ctx.lineTo(i * (width - 1) / 255, y);
    }
    ctx.stroke();
  }
}

export function installDevelopWorkspace(engine, config, history, commands) {
  const panel = byId('develop-workspace');
  const chooser = byId('develop-source');
  const stage = byId('develop-preview');
  const nativePreview = byId('develop-native-preview');
  const inspector = byId('develop-controls');
  const undo = byId('develop-undo');
  const redo = byId('develop-redo');
  const reset = byId('develop-reset');
  const autoEnhance = byId('develop-auto-enhance');
  const visionRow = byId('develop-quick-vision');
  const removeBgBtn = byId('develop-remove-bg');
  const liftSubjectBtn = byId('develop-lift-subject');
  const divider = byId('develop-divider');
  const clipping = byId('develop-clipping');
  const original = document.createElement('canvas');
  const controls = [];
  const groupToggles = new Map();
  const panels = [];
  const overlays = [];
  let layer;
  let draft;
  let visionBusy = false;
  let comparison = 'after';
  let scheduled;
  let sourceKey;
  let requested;
  let frame;
  let sampling = false;
  let autoBalance;
  let pickBalance;
  let balanceHint;
  let pointerMode = '';
  const fallbackSources = new WeakMap();

  function draw() {
    scheduled = undefined;
    if (panel.hidden || !layer?.link?.naturalWidth || !layer.link.complete) return;
    const source = layer.link.src;
    const actual = draft ?? layer._formaDevelop;
    const unwarped = pointerMode.startsWith('mask-') || pointerMode === 'heal';
    const recipe = unwarped && actual?.geometry ? { ...actual, geometry: undefined } : actual;
    if (source !== sourceKey) {
      sourceKey = source;
      copyImage(original, layer.link, previewSize);
    }
    const warning = clipping.checked;
    if (source !== requested?.sourceKey || actual !== requested.actual ||
        unwarped !== requested.unwarped || warning !== requested.clipping) {
      requested = { sourceKey: source, actual, unwarped, clipping: warning };
      requestPreview({ ...requested, recipe, source: original, sourceWidth: layer.link.naturalWidth });
    }
    const visibleFrame = frame?.sourceKey === source ? frame : undefined;
    const adjusted = visibleFrame?.output ?? original;
    const markings = visibleFrame?.mask;
    if (stage.width !== original.width || stage.height !== original.height) {
      stage.width = original.width;
      stage.height = original.height;
    }
    const { width, height } = stage;
    const ctx = stage.getContext('2d');
    ctx.clearRect(0, 0, width, height);
    if (comparison !== 'after') ctx.drawImage(original, 0, 0);
    if (comparison === 'before') {
      for (const overlay of overlays) overlay(ctx, width, height, recipe);
      return;
    }
    const x = comparison === 'split' ? Math.round(width * Number(divider.value) / 100) : 0;
    if (x < width) {
      const area = [x, 0, width - x, height];
      ctx.drawImage(adjusted, ...area, ...area);
      if (clipping.checked && markings) ctx.drawImage(markings, ...area, ...area);
    }
    if (comparison === 'split') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(Math.max(0, Math.min(width - 2, x - 1)), 0, 2, height);
    }
    for (const overlay of overlays) overlay(ctx, width, height, recipe);
  }

  function schedule() {
    if (!scheduled) scheduled = requestAnimationFrame(draw);
  }

  const requestPreview = previewRenderer((request, next, engine) => {
    frame?.output?.close?.();
    frame?.mask?.close?.();
    frame = { ...next, sourceKey: request.sourceKey };
    panel.dataset.previewEngine = engine;
    panel.dataset.previewRevision = request.id;
    paintHistogram(byId('develop-histogram'), next.bins);
    byId('develop-readout').textContent = next.count
      ? `Clipping · ${(100 * next.shadows / next.count).toFixed(1)}% shadows · ${(100 * next.highlights / next.count).toFixed(1)}% highlights`
      : '';
    schedule();
  }, error => commands.status(error.message || String(error)));

  function updateControls() {
    const recipe = draft ?? normalizeRecipe(layer?._formaDevelop);
    for (const [group, toggle] of groupToggles) {
      toggle.checked = recipe[group].enabled;
      toggle.disabled = !layer;
    }
    for (const { group, key, input, value, resetField } of controls) {
      input.value = recipe[group][key];
      input.disabled = !layer || !recipe[group].enabled;
      value.textContent = key === 'exposure' ? `${Number(input.value).toFixed(2)} EV` : input.value;
      resetField.disabled = !layer || Number(input.value) === 0;
    }
    reset.disabled = !layer;
    if (autoBalance) autoBalance.disabled = pickBalance.disabled = !layer || !recipe.color.enabled;
    undo.disabled = !history.can_undo();
    redo.disabled = !history.can_redo();
    if (autoEnhance) autoEnhance.disabled = !layer;
    if (visionRow) visionRow.hidden = !commands.detectMask;
    if (removeBgBtn) removeBgBtn.disabled = !layer || visionBusy;
    if (liftSubjectBtn) liftSubjectBtn.disabled = !layer || visionBusy;
    for (const sync of panels) sync(recipe, !!layer);
    stage.classList.toggle('split-drag', comparison === 'split' && !sampling && !pointerMode && !!layer);
  }

  async function commit(next) {
    if (!layer) return;
    next = normalizeRecipe(next);
    const target = layer;
    const prior = target._formaDevelop;
    draft = undefined;
    if (JSON.stringify(normalizeRecipe(prior)) === JSON.stringify(next)) {
      updateControls();
      schedule();
      return;
    }
    const assign = recipe => {
      target._formaDevelop = recipe;
      config.need_render = true;
      updateControls();
      schedule();
    };
    await history.do_action({
      action_id: 'forma_develop', action_description: 'Develop photo',
      memory_estimate: 0, database_estimate: 0,
      do: () => assign(next), undo: () => assign(prior), free() {},
    });
    updateControls();
  }

  for (const [group, fields] of Object.entries(groups)) {
    const section = document.createElement('details');
    section.className = 'develop-group';
    section.open = group === 'light' || group === 'color';
    const heading = document.createElement('summary');
    heading.textContent = names[group];
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    const toggleLabel = document.createElement('label');
    toggleLabel.append(toggle, `Enable ${names[group]}`);
    section.append(heading, toggleLabel);
    groupToggles.set(group, toggle);
    toggle.onchange = () => {
      if (group === 'color' && !toggle.checked) setSampling(false);
      const recipe = normalizeRecipe(layer?._formaDevelop);
      recipe[group].enabled = toggle.checked;
      void commit(recipe);
    };
    if (group === 'color') {
      const balance = document.createElement('div');
      balance.className = 'develop-balance';
      autoBalance = document.createElement('button');
      autoBalance.type = 'button';
      autoBalance.textContent = 'Auto white balance';
      pickBalance = document.createElement('button');
      pickBalance.type = 'button';
      pickBalance.textContent = 'Sample neutral';
      pickBalance.setAttribute('aria-pressed', 'false');
      balanceHint = document.createElement('output');
      balanceHint.setAttribute('role', 'status');
      balance.append(autoBalance, pickBalance, balanceHint);
      section.append(balance);
    }
    for (const [key, [label, min, max, step, help]] of Object.entries(fields)) {
      const row = document.createElement('div');
      row.className = 'develop-field';
      row.title = help;
      const caption = document.createElement('div');
      caption.className = 'develop-field-heading';
      const input = document.createElement('input');
      input.type = 'range';
      input.setAttribute('aria-label', label);
      input.id = `develop-${key}`;
      Object.assign(input, { min, max, step });
      const captionLabel = document.createElement('label');
      captionLabel.htmlFor = input.id;
      captionLabel.textContent = label;
      const value = document.createElement('output');
      value.setAttribute('for', input.id);
      const resetField = document.createElement('button');
      resetField.type = 'button';
      resetField.textContent = 'Reset';
      resetField.setAttribute('aria-label', `Reset ${label}`);
      controls.push({ group, key, input, value, resetField });
      input.oninput = () => {
        draft = normalizeRecipe(layer?._formaDevelop);
        draft[group][key] = Number(input.value);
        updateControls();
        schedule();
      };
      input.onchange = () => {
        const next = normalizeRecipe(layer?._formaDevelop);
        next[group][key] = Number(input.value);
        void commit(next);
      };
      resetField.onclick = () => {
        const next = normalizeRecipe(layer?._formaDevelop);
        next[group][key] = 0;
        void commit(next);
      };
      input.title = 'Double-click to reset';
      input.ondblclick = () => resetField.click();
      captionLabel.ondblclick = () => resetField.click();
      caption.append(captionLabel, value, resetField);
      row.append(caption, input);
      section.append(row);
    }
    inspector.append(section);
  }

  function setSampling(enabled) {
    sampling = enabled;
    if (enabled) setMode('');
    stage.classList.toggle('sampling', enabled);
    pickBalance.setAttribute('aria-pressed', String(enabled));
    balanceHint.textContent = enabled ? 'Click a neutral gray or white area in the photo.' : '';
  }

  function applyBalance(region, automatic) {
    if (!layer?.link?.naturalWidth) return;
    const context = original.getContext('2d');
    const settings = estimateWhiteBalance(context.getImageData(...region).data, automatic);
    setSampling(false);
    if (!settings) {
      balanceHint.textContent = 'Try a neutral area with detail.';
      return;
    }
    const recipe = normalizeRecipe(layer._formaDevelop);
    recipe.color.temperature = settings.temperature;
    recipe.color.tint = settings.tint;
    void commit(recipe);
  }

  autoBalance.onclick = () => applyBalance([0, 0, original.width, original.height], true);
  pickBalance.onclick = () => setSampling(!sampling);
  stage.onclick = event => {
    if (!sampling) return;
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(original.width - 1, Math.round((event.clientX - rect.left) * original.width / rect.width) - 2));
    const y = Math.max(0, Math.min(original.height - 1, Math.round((event.clientY - rect.top) * original.height / rect.height) - 2));
    applyBalance([x, y, Math.min(5, original.width - x), Math.min(5, original.height - y)], false);
  };

  let draggingSplit = false;
  const updateSplit = event => {
    const rect = stage.getBoundingClientRect();
    if (!rect.width) return;
    divider.value = String(Math.round(Math.max(0, Math.min(100, 100 * (event.clientX - rect.left) / rect.width))));
    schedule();
  };
  stage.addEventListener('pointerdown', event => {
    if (comparison !== 'split' || sampling || pointerMode || !layer) return;
    draggingSplit = true;
    stage.setPointerCapture?.(event.pointerId);
    updateSplit(event);
  });
  stage.addEventListener('pointermove', event => {
    if (draggingSplit) updateSplit(event);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    stage.addEventListener(type, event => {
      if (!draggingSplit) return;
      draggingSplit = false;
      if (stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
    });
  }

  function changeLayer(next) {
    layer = next;
    draft = undefined;
    setSampling(false);
    setMode('');
    stage.hidden = !layer;
    if (!layer) {
      paintHistogram(byId('develop-histogram'), []);
      byId('develop-readout').textContent = '';
    }
    byId('develop-empty').hidden = !!layer;
    updateControls();
    schedule();
    const image = next?.link;
    if (image && (!image.complete || !image.naturalWidth)) {
      image.decode().then(() => {
        if (layer?.link !== image || panel.hidden) return;
        updateControls();
        schedule();
      }).catch(error => {
        if (layer?.link === image && !panel.hidden) commands.status(error.message || String(error));
      });
    }
  }

  function reload() {
    if (panel.hidden) return;
    const sources = engine.get_sorted_layers().filter(item => item.type === 'image' && item.link && !item.is_vector);
    const next = sources.includes(layer) ? layer :
      sources.find(item => item.id === config.layer?.id) ?? sources.find(item => item.visible) ?? sources[0];
    chooser.replaceChildren(...sources.map(source => new Option(source.name, String(source.id))));
    chooser.disabled = !next;
    if (next) chooser.value = next.id;
    changeLayer(next);
  }

  function workspace(develop) {
    panel.hidden = !develop;
    document.body.dataset.photoWorkspace = develop ? 'develop' : 'compose';
    byId('photo-compose').setAttribute('aria-pressed', String(!develop));
    byId('photo-develop').setAttribute('aria-pressed', String(develop));
    if (develop) {
      layer = undefined;
      reload();
    } else {
      engine.Base_gui.prepare_canvas();
      config.need_render = true;
    }
  }

  async function navigateHistory(command) {
    await history[command]();
    reload();
  }

  function setMode(next) {
    pointerMode = next;
    if (next && sampling) setSampling(false);
    if (next !== 'native-photo') {
      nativePreview.hidden = true;
      nativePreview.removeAttribute('src');
      stage.hidden = !layer;
    }
    stage.classList.toggle('editing-geometry', !!next && next !== 'native-photo');
    updateControls();
  }

  function replace(next, apply) {
    if (apply) {
      void commit(next);
    } else if (layer) {
      draft = normalizeRecipe(next);
      updateControls();
      schedule();
    }
  }

  const access = {
    ...commands, stage,
    available: () => !!layer,
    recipe: () => draft ?? normalizeRecipe(layer?._formaDevelop),
    committed: () => normalizeRecipe(layer?._formaDevelop),
    layerName: () => layer?.name ?? '',
    layerKey: () => layer?.link,
    original: () => original,
    source() {
      if (layer?._formaSource) return layer._formaSource;
      if (!layer?.link) return undefined;
      const url = layer.link.src;
      if (fallbackSources.get(layer)?.url !== url) {
        fallbackSources.set(layer, { url, asset: originalPhoto(layer.name, url) });
      }
      return fallbackSources.get(layer).asset;
    },
    showNativePreview(pixels) {
      nativePreview.src = pixels;
      nativePreview.hidden = false;
      stage.hidden = true;
    },
    clearNativePreview() { setMode(''); schedule(); },
    async addLayer(data, name) {
      const img = new Image();
      img.src = data;
      await img.decode();
      await engine.insert({ type: 'image', name, data, width: img.naturalWidth, height: img.naturalHeight,
        width_original: img.naturalWidth, height_original: img.naturalHeight }, false);
      reload();
    },
    repaint: schedule,
    refresh: updateControls,
    compare(mode) { panel.querySelector(`[data-compare="${mode}"]`)?.click(); },
    mode: () => pointerMode,
    setMode,
    cancel() { draft = undefined; setMode(''); schedule(); },
    replace,
    edit(change, apply) {
      const next = normalizeRecipe(draft ?? layer?._formaDevelop);
      change(next);
      replace(next, apply ?? true);
    },
    async applyAll(recipe) {
      const entries = config.layers.filter(item => item.type === 'image' && item.link && !item.is_vector)
        .map(item => ({ item, prior: item._formaDevelop, next: normalizeRecipe(recipe) }));
      if (!entries.length) return;
      draft = undefined;
      const assign = key => {
        for (const entry of entries) entry.item._formaDevelop = entry[key];
        config.need_render = true;
        updateControls();
        schedule();
      };
      await history.do_action({
        action_id: 'forma_batch_develop', action_description: 'Apply Develop preset to photo layers',
        memory_estimate: 0, database_estimate: 0,
        do: () => assign('next'), undo: () => assign('prior'), free() {},
      });
      updateControls();
      commands.status(`Updated ${entries.length} photo ${entries.length === 1 ? 'layer' : 'layers'}.`);
    },
  };
  panels.push(installPresetControls(inspector, access), installGradingControls(inspector, access));
  const geometry = installGeometryControls(inspector, access);
  panels.push(geometry.sync);
  overlays.push(geometry.overlay);
  panels.push(installAssistControls(inspector, access));
  const masks = installMaskControls(inspector, access);
  panels.push(masks.sync);
  overlays.push(masks.overlay);
  const heal = installHealControls(inspector, access);
  panels.push(heal.sync);
  overlays.push(heal.overlay);
  panels.push(installNativePhotoControls(inspector, access));

  reset.onclick = () => { void commit(normalizeRecipe()); };
  if (autoEnhance) {
    autoEnhance.onclick = () => {
      if (!layer?.link?.naturalWidth) return;
      const data = analyzePhoto(original.getContext('2d').getImageData(0, 0, original.width, original.height).data, original.width);
      if (!data.count) {
        commands.status('Open a visible photo for automatic enhancement.');
        return;
      }
      void commit(adaptPhoto(normalizeRecipe(layer._formaDevelop), data, 'enhance'));
      commands.status('Auto enhance applied — fine-tune sliders below.');
    };
  }
  async function detectSubjectForActiveLayer(label) {
    if (!commands.detectMask || !layer?.link?.naturalWidth || visionBusy) return null;
    const activeLayer = layer;
    visionBusy = true;
    updateControls();
    commands.status(`${label}…`);
    try {
      const raster = await commands.detectMask('subject', original);
      if (layer !== activeLayer) return null;
      return { activeLayer, raster };
    } finally {
      visionBusy = false;
      updateControls();
    }
  }
  removeBgBtn?.addEventListener('click', async () => {
    try {
      const result = await detectSubjectForActiveLayer('Removing background');
      if (!result) return;
      const [mask] = normalizeMasks([{ type: 'subject', name: 'Background', cutout: true, invert: true, raster: result.raster }]);
      if (!mask?.raster) throw new Error('The detected subject mask could not be read.');
      await prepareDevelopMasks({ masks: [mask] });
      if (layer !== result.activeLayer) return;
      const recipe = normalizeRecipe(result.activeLayer._formaDevelop);
      const existing = (recipe.masks ?? []).filter(item => !(item.type === 'subject' && item.cutout && item.invert));
      recipe.masks = [...existing, mask];
      config.TRANSPARENCY = true;
      await commit(recipe);
      commands.status('Background removed — fine-tune under Selective masks.');
    } catch (error) {
      commands.status(error?.message || String(error));
    }
  });
  liftSubjectBtn?.addEventListener('click', async () => {
    try {
      const result = await detectSubjectForActiveLayer('Lifting subject to layer');
      if (!result) return;
      const maskImg = new Image();
      maskImg.src = result.raster;
      await maskImg.decode();
      const sourceImg = result.activeLayer.link;
      await sourceImg.decode?.();
      if (layer !== result.activeLayer) return;
      const w = sourceImg.naturalWidth, h = sourceImg.naturalHeight;
      const maskCanvas = document.createElement('canvas');
      maskCanvas.width = w;
      maskCanvas.height = h;
      const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
      mCtx.drawImage(maskImg, 0, 0, w, h);
      const imgData = mCtx.getImageData(0, 0, w, h);
      const pixels = imgData.data;
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i + 3] = Math.round(pixels[i] * pixels[i + 3] / 255);
      }
      mCtx.putImageData(imgData, 0, 0);
      mCtx.globalCompositeOperation = 'source-in';
      mCtx.drawImage(sourceImg, 0, 0, w, h);
      config.TRANSPARENCY = true;
      const baseName = result.activeLayer.name.replace(/\.[^.]+$/, '') || 'Photo';
      await access.addLayer(maskCanvas.toDataURL('image/png'), `${baseName} · Subject`);
      maskCanvas.width = maskCanvas.height = 1;
      commands.status(`Added "${baseName} · Subject" as a transparent layer in Compose.`);
    } catch (error) {
      commands.status(error?.message || String(error));
    }
  });
  undo.onclick = () => { void navigateHistory('undo_action'); };
  redo.onclick = () => { void navigateHistory('redo_action'); };
  chooser.onchange = () => changeLayer(config.layers.find(item => item.id === Number(chooser.value)));
  byId('photo-compose').onclick = () => workspace(false);
  byId('photo-develop').onclick = () => workspace(true);
  for (const button of panel.querySelectorAll('[data-compare]')) {
    button.onclick = () => {
      comparison = button.dataset.compare;
      for (const peer of panel.querySelectorAll('[data-compare]')) {
        peer.setAttribute('aria-pressed', String(peer === button));
      }
      divider.hidden = comparison !== 'split';
      stage.classList.toggle('split-drag', comparison === 'split' && !sampling && !pointerMode && !!layer);
      schedule();
    };
  }
  divider.oninput = schedule;
  clipping.onchange = schedule;
  let peekRestore;
  window.addEventListener('keydown', event => {
    if (panel.hidden) return;
    const shortcut = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    const editingField = /^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName);
    if (key === 'escape' && sampling) setSampling(false);
    if (key === 'escape' && pointerMode) access.cancel();
    if (!shortcut && !editingField && event.key === '\\' && !event.repeat && comparison !== 'before') {
      peekRestore = comparison;
      access.compare('before');
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (shortcut && (key === 'z' || key === 'y')) {
      event.preventDefault();
      event.stopImmediatePropagation();
      void navigateHistory(key === 'y' || event.shiftKey ? 'redo_action' : 'undo_action');
    } else if (!shortcut) {
      event.stopPropagation();
    }
  }, true);
  window.addEventListener('keyup', event => {
    if (peekRestore && event.key === '\\') {
      const restore = peekRestore;
      peekRestore = undefined;
      access.compare(restore);
    }
  }, true);
  return { reload, workspace };
}
