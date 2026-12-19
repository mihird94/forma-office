import { installLayerControls } from './layer-controls.js';
import { installDevelopCompositor, loadDevelopRecipes, saveDevelopRecipes } from './develop-composite.js';
import { installDevelopWorkspace } from './develop-ui.js';
import { installFilmstrip } from './filmstrip.js';
import { trimToDevelopCrop } from './develop-geometry.js';
import { prepareDevelopMasks } from './develop-masks.js';
import { connectNativePhoto, isRawSource, loadOriginalPhotos, nativeRawExtensions, originalPhoto, normalizeNativeSettings, saveOriginalPhotos } from './develop-native.js';
import { decodeProjectArchive, encodeProjectArchive } from './project-io.js';

const byId = id => document.getElementById(id);
const status = message => { byId('photo-status').textContent = message; };
const bridge = window.webkit?.messageHandlers?.photo;
const nativePhoto = connectNativePhoto(bridge);
let title = 'Untitled';
let busy = false;
let savedAction;
let developWorkspace;
let withDevelopedLayers;
const currentAction = () => window.State?.action_history[window.State.action_history_index - 1];
const isDirty = () => window.State && savedAction !== currentAction();
const syncDirtyIndicator = () => {
  const dirty = byId('photo-dirty');
  if (dirty) dirty.hidden = !isDirty();
};

function dataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function composite(trim = true) {
  const { WIDTH, HEIGHT, TRANSPARENCY, layers } = window.AppConfig;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  window.Layers.convert_layers_to_canvas(ctx, null, false);
  if (!TRANSPARENCY) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = 1;
    ctx.filter = 'none';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }
  const visible = layers.filter(layer => layer.visible && layer.type != null);
  const [single] = visible;
  return trim && visible.length === 1 && single.type === 'image'
    && !single.x && !single.y && !single.rotate && WIDTH === single.width && HEIGHT === single.height
    ? trimToDevelopCrop(canvas, single._formaDevelop?.geometry) : canvas;
}

function readyPhotoSources() {
  return Promise.all(window.AppConfig.layers.filter(layer => layer.type === 'image' && layer.link)
    .flatMap(layer => [layer.link.decode(), prepareDevelopMasks(layer._formaDevelop)]));
}

async function pngBlob() {
  await readyPhotoSources();
  const output = withDevelopedLayers(composite);
  return new Promise((resolve, reject) => output.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('PNG encoding failed.')), 'image/png'));
}

async function saveBlob(blob, name) {
  if (bridge) return bridge.postMessage({ action: 'save', name, data: (await dataURL(blob)).split(',')[1] });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

async function validateProject(doc) {
  if (!Number.isSafeInteger(doc?.info?.width) || !Number.isSafeInteger(doc.info.height) ||
      doc.info.width < 1 || doc.info.height < 1 || doc.info.width * doc.info.height > 100_000_000 ||
      !Array.isArray(doc.layers) || !doc.layers.length || !Array.isArray(doc.data)) {
    throw new Error('Invalid or oversized layered document.');
  }
  const ids = new Set();
  const images = new Map(doc.data.map(entry => [entry.id, entry.data]));
  const tools = window.Layers.Base_gui.GUI_tools.tools_modules;
  for (const layer of doc.layers) {
    if (!Number.isSafeInteger(layer.id) || ids.has(layer.id) || typeof layer.name !== 'string' ||
        (layer.filters ?? []).some(f => !/^[\w-]+$/.test(f.name) || !Number.isSafeInteger(f.id))) {
      throw new Error('Invalid layer details.');
    }
    ids.add(layer.id);
    if (layer.type === 'image') {
      const src = images.get(layer.id);
      if (!/^data:image\/(png|jpeg|webp|gif|heic|heif);base64,/i.test(src)) throw new Error('Missing embedded image.');
      const probe = new Image();
      probe.src = src;
      await probe.decode();
    } else if (layer.type != null && (!Object.hasOwn(tools, layer.type) ||
      layer.render_function?.[0] !== layer.type || layer.render_function?.[1] !== 'render')) {
      throw new Error('Unsupported layer type.');
    }
  }
}

const isHEIC = name => /\.hei[cf]$/i.test(name);

async function developFileImage(file, purpose) {
  const raw = isRawSource(file.name);
  const source = isHEIC(file.name) ? file.slice(0, file.size, 'image/heic') : file;
  const image = new Image();
  if (!raw) {
    const url = URL.createObjectURL(source);
    try {
      image.src = url;
      await image.decode();
      return image;
    } catch (error) {
      if (!isHEIC(file.name) || !nativePhoto) throw error;
    } finally { URL.revokeObjectURL(url); }
  }
  if (!nativePhoto) throw new Error('Open camera RAW files in the native Forma Photo app.');
  const original = originalPhoto(file.name, await dataURL(source));
  if (!original) throw new Error('The camera original exceeds the supported size.');
  image.src = await nativePhoto.decode(original, purpose);
  await image.decode();
  return image;
}

async function openRaster(name, src, original = originalPhoto(name, src)) {
  const keepSource = isHEIC(name);
  const img = new Image();
  img.src = src;
  try {
    await img.decode();
  } catch (error) {
    if (keepSource) throw new Error('This HEIC image could not be decoded by WebKit.', { cause: error });
    throw error;
  }
  const { naturalWidth: width, naturalHeight: height } = img;
  if (width * height > 100_000_000) throw new Error('Image exceeds the 100 megapixel canvas limit.');
  let pixels = src;
  // Keep HEIC compressed until a pixel edit or export needs the canvas. WebKit
  // renders the source directly, and the editable project still embeds PNGs.
  if (!keepSource && !isRawSource(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0);
    pixels = canvas.toDataURL('image/png');
  }
  const project = {
    info: { width, height, version: '4.14.3', layer_active: 1 },
    layers: [{ id: 1, name, type: 'image', width, height, width_original: width, height_original: height }],
    data: [{ id: 1, data: pixels }],
  };
  if (original) saveOriginalPhotos(project, [{ id: 1, type: 'image', _formaSource: original }]);
  await openProject(project, name);
}

async function openCameraRaw(name, source) {
  if (!nativePhoto) throw new Error('Open camera RAW files in the native Forma Photo app.');
  status('Developing the camera RAW original…');
  const raster = await nativePhoto.render(source, normalizeNativeSettings(), 'compose');
  await openRaster(name, raster, source);
}

async function openFile(file) {
  if (/\.(fphoto|json)$/i.test(file.name)) {
    const project = decodeProjectArchive(await file.arrayBuffer());
    await validateProject(project);
    await openProject(project, file.name);
  } else if (/\.psd$/i.test(file.name)) {
    const { project, note } = (await import('./psd.js')).openPsd(await file.arrayBuffer());
    await validateProject(project);
    await openProject(project, file.name, note);
  } else if (isRawSource(file.name)) {
    await openCameraRaw(file.name, originalPhoto(file.name, await dataURL(file)));
  } else {
    const image = isHEIC(file.name) ? file.slice(0, file.size, 'image/heic') : file;
    await openRaster(file.name, await dataURL(image));
  }
}

async function openProject(project, name, note = '') {
  await nativePhoto?.clear();
  loadOriginalPhotos(project);
  loadDevelopRecipes(project);
  await Promise.all(project.layers.map(layer => prepareDevelopMasks(layer._formaDevelop)));
  await window.FileOpen.load_json(project);
  window.AppConfig.TRANSPARENCY = project.info.transparent ?? true;
  window.AppConfig.need_render = true;
  window.Layers.Base_gui.prepare_canvas();
  window.Layers.Base_gui.GUI_preview.zoom_auto(true);
  if (bridge) await bridge.postMessage({ action: 'resetProject' });
  title = name.replace(/\.[^.]+$/, '') || 'Untitled';
  byId('photo-title').textContent = title;
  document.title = title + ' — Forma Photo';
  savedAction = currentAction();
  syncDirtyIndicator();
  developWorkspace?.reload();
  status(note || (project.originalPhotos ? 'Opened original · Switch to Develop (⌘2) for exposure, color & 16-bit export' : 'Switch to Develop (⌘2) for light, color, presets & masks'));
}

async function run(action) {
  if (busy) return;
  busy = true;
  try {
    status('');
    await action();
  } catch (error) {
    status(error?.message || String(error));
  } finally {
    busy = false;
  }
}

function saveProject() {
  return run(async () => {
    // Wait for pending raster replacements (crop, erase, undo) before serializing.
    await readyPhotoSources();
    const state = currentAction();
    const doc = JSON.parse(window.FileSave.export_as_json());
    doc.info.transparent = window.AppConfig.TRANSPARENCY;
    saveDevelopRecipes(doc, window.AppConfig.layers);
    saveOriginalPhotos(doc, window.AppConfig.layers);
    const archive = encodeProjectArchive(doc);
    const saved = await saveBlob(new Blob([archive], { type: 'application/zip' }), title + '.fphoto');
    if (saved) {
      savedAction = state;
      syncDirtyIndicator();
      status(bridge ? 'Project saved' : 'Project downloaded');
    }
  });
}

window.addEventListener('load', () => {
  savedAction = currentAction();
  installLayerControls();
  withDevelopedLayers = installDevelopCompositor(window.Layers, window.AppConfig, window.State);
  developWorkspace = installDevelopWorkspace(window.Layers, window.AppConfig, window.State, {
    status, native: nativePhoto,
    sourceFileTypes: 'image/*,.heic,.heif' + (nativePhoto ? ',' + nativeRawExtensions : ''),
    decodeReference: file => developFileImage(file, 'preview'),
    detectMask: bridge && (async (kind, canvas) => {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const base64 = (await dataURL(blob)).split(',')[1];
      const png = await bridge.postMessage({ action: 'make-mask', kind, data: base64 });
      return `data:image/png;base64,${png}`;
    }),
    saveFile: (blob, name) => run(() => saveBlob(blob, name)),
    batch: (files, recipe) => run(async () => {
      await prepareDevelopMasks(recipe);
      const { renderBatch } = await import('./develop-batch.js');
      const { blob, count, skipped } = await renderBatch(files, recipe, file => developFileImage(file, 'compose'), status);
      if (await saveBlob(blob, 'developed-photos.zip')) {
        status(`Exported ${count} ${count === 1 ? 'photo' : 'photos'}${skipped ? ` · ${skipped} skipped` : ''}.`);
      }
    }),
  });
  const picker = byId('photo-file');
  if (nativePhoto) picker.accept += ',' + nativeRawExtensions;
  const replaceDocument = file => {
    if (isDirty() && !confirm('Open this file and discard unsaved changes?')) return;
    run(() => openFile(file));
  };
  byId('photo-open').onclick = () => bridge ? bridge.postMessage({ action: 'open' }) : picker.click();
  byId('develop-empty-open')?.addEventListener('click', () => byId('photo-open').click());
  const helpDialog = byId('photo-help');
  byId('photo-help-btn')?.addEventListener('click', () => {
    if (helpDialog?.open) helpDialog.close();
    else helpDialog?.showModal();
  });
  byId('photo-help-close')?.addEventListener('click', () => helpDialog?.close());
  helpDialog?.addEventListener('click', event => {
    if (event.target === helpDialog) helpDialog.close();
  });
  const filmstrip = installFilmstrip({
    bridge,
    openFile: file => run(() => openFile(file)),
    openBytes: (name, mime, encoded) => run(() => window.formaPhoto.openBytes(name, mime, encoded)),
    getActiveLayer: () => window.AppConfig?.layers?.find(item => item.type === 'image' && item.link && !item.is_vector),
    applyRecipeToActiveLayer: async recipe => {
      const target = window.AppConfig?.layers?.find(item => item.type === 'image' && item.link && !item.is_vector);
      if (!target) return;
      target._formaDevelop = recipe;
      window.AppConfig.need_render = true;
      developWorkspace?.reload();
    },
    decodeReference: file => developFileImage(file, 'compose'),
    saveFile: (blob, name) => run(() => saveBlob(blob, name)),
    status,
  });
  byId('photo-folder')?.addEventListener('click', () => { void filmstrip.pickFolder(); });
  if (window.State?.do_action) {
    for (const method of ['do_action', 'undo_action', 'redo_action']) {
      const original = window.State[method].bind(window.State);
      window.State[method] = async (...args) => {
        try { return await original(...args); }
        finally { syncDirtyIndicator(); }
      };
    }
  }
  picker.onchange = () => {
    const file = picker.files[0];
    picker.value = '';
    if (file) replaceDocument(file);
  };
  byId('photo-save').onclick = saveProject;
  byId('photo-export').onclick = () => run(async () => {
    await saveBlob(await pngBlob(), title + '-edited.png');
  });
  byId('photo-psd').onclick = () => run(async () => {
    const { exportPsd } = await import('./psd.js');
    await readyPhotoSources();
    const blob = withDevelopedLayers(() => exportPsd(window.Layers, composite(false)));
    await saveBlob(blob, title + '-edited.psd');
  });
  byId('photo-copy').onclick = () => run(async () => {
    if (bridge) {
      await bridge.postMessage({ action: 'copy', data: (await dataURL(await pngBlob())).split(',')[1] });
    } else {
      if (!navigator.clipboard?.write || !window.ClipboardItem) throw new Error('Clipboard unavailable. Use Export PNG.');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob() })]);
    }
    status('PNG copied');
  });

  // Route the editor's File menu and keyboard shortcuts to the same project commands.
  window.FileSave.save = saveProject;
  const saveImage = window.FileSave.save_action.bind(window.FileSave);
  window.FileSave.save_action = (...args) => withDevelopedLayers(() => saveImage(...args));
  const saveDataURL = window.FileSave.save_data_url.bind(window.FileSave);
  window.FileSave.save_data_url = (...args) => withDevelopedLayers(() => saveDataURL(...args));
  window.FileOpen.open_file = () => byId('photo-open').click();
  window.addEventListener('keydown', event => {
    if (!(event.metaKey || event.ctrlKey)) return;
    const key = event.key.toLowerCase();
    if (!event.shiftKey && !event.altKey && key === 'b' &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.body.classList.toggle('photo-hide-sidebar');
      window.Layers?.Base_gui?.prepare_canvas?.();
      return;
    }
    const command = event.shiftKey
      ? { e: 'photo-export', c: 'photo-copy', o: 'photo-folder' }[key]
      : { s: 'photo-save', o: 'photo-open', 1: 'photo-compose', 2: 'photo-develop' }[key];
    if (command) {
      event.preventDefault();
      event.stopImmediatePropagation();
      byId(command).click();
    }
  }, true);
  window.addEventListener('drop', event => {
    const file = event.dataTransfer?.files[0];
    if (!file || (!isRawSource(file.name) && !/\.(psd|fphoto|json|hei[cf])$/i.test(file.name))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    replaceDocument(file);
  }, true);

  // The upstream popup templates use inline event attributes. Delegate their
  // fixed actions here so imported documents cannot execute inline scripts.
  const popups = byId('popups');
  popups.addEventListener('change', event => {
    if (event.target.matches('[onchange],input[type=checkbox][onclick]')) window.POP?.onChangeEvent();
  });
  popups.addEventListener('input', event => {
    if (!event.target.matches('input[type=range][oninput]')) return;
    const label = event.target.closest('tr')?.querySelector('.range_value');
    if (label) label.textContent = event.target.value;
    window.POP?.preview_handler();
  });

  window.formaPhoto = {
    isDirty,
    async openBytes(name, mime, encoded) {
      if (isRawSource(name)) {
        await openCameraRaw(name, { name, encoded });
        return;
      }
      if (isHEIC(name)) {
        status('Opening HEIC…');
        try {
          await openRaster(name, `data:image/heic;base64,${encoded}`);
        } catch (error) {
          status('');
          throw error;
        }
        return;
      }
      const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      await openFile(new File([bytes], name, { type: mime }));
    },
  };
  if (bridge) bridge.postMessage({ action: 'ready' }).catch(error => status(error.message));
});
