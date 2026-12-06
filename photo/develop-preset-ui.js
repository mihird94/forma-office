import { builtInPresets, copyDevelopRecipe, customPresets, pasteDevelopRecipe, readEditingRecipe, recipeAtIntensity, removeCustomPreset, storeCustomPreset, stringifyEditingRecipe } from './develop-presets.js';
import { prepareDevelopMasks } from './develop-masks.js';
import { copyImage, renderDeveloped } from './develop-render.js';
import { button, field, filePicker, section, toolbar } from './develop-widgets.js';

export function installPresetControls(container, access) {
  const group = section(container, 'Presets and recipes');
  let presets = [];
  let active;
  let paintedSource;
  let intensityValue = 100;
  const gallery = document.createElement('div');
  gallery.className = 'develop-presets';
  gallery.setAttribute('role', 'group');
  gallery.setAttribute('aria-label', 'Presets');
  group.append(gallery);
  const description = document.createElement('output');
  description.className = 'develop-preset-description';
  group.append(description);
  function list() {
    gallery.replaceChildren();
    presets = [...builtInPresets, ...customPresets().map(preset => ({ ...preset, custom: true }))].map(preset => {
      const item = button(gallery, preset.name, () => {
        active = preset;
        preview();
      });
      if (preset.description) item.title = preset.description;
      const image = document.createElement('canvas');
      image.width = 90;
      image.height = 60;
      image.setAttribute('aria-hidden', 'true');
      item.prepend(image);
      return { preset, item, image };
    });
    paintedSource = undefined;
    thumbnails();
  }

  function thumbnails() {
    const source = access.layerKey();
    if (!group.open || !source?.complete || !source.naturalWidth || paintedSource === source) return;
    paintedSource = source;
    const sample = document.createElement('canvas');
    copyImage(sample, source, 96);
    const frame = document.createElement('canvas');
    for (const { preset, image } of presets) {
      const { native, masks, ...recipe } = preset.recipe;
      renderDeveloped(frame, sample, recipe, 96, undefined, source.naturalWidth);
      const context = image.getContext('2d');
      const scale = Math.max(image.width / frame.width, image.height / frame.height);
      const width = frame.width * scale, height = frame.height * scale;
      context.clearRect(0, 0, image.width, image.height);
      context.drawImage(frame, (image.width - width) / 2, (image.height - height) / 2, width, height);
    }
  }
  group.ontoggle = thumbnails;

  const intensity = field(group, 'Preset intensity', { min: 0, max: 100 }, value => {
    intensityValue = value;
    preview();
  });
  function preview() {
    if (active) access.replace(recipeAtIntensity(active.recipe, intensityValue), false);
  }
  const actions = toolbar(group);
  const apply = button(actions, 'Apply preset', () => {
    if (active) void activate(() => recipeAtIntensity(active.recipe, intensityValue));
  });
  const cancel = button(actions, 'Cancel preview', () => {
    active = undefined;
    access.cancel();
  });
  const applyAll = button(actions, 'Apply to photo layers', () => {
    if (active) void activate(() => recipeAtIntensity(active.recipe, intensityValue), true);
  });

  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 100;
  name.placeholder = 'Custom preset name';
  name.setAttribute('aria-label', 'Custom preset name');
  group.append(name);
  const customTools = toolbar(group);
  const save = button(customTools, 'Save custom preset', () => {
    const value = name.value.trim();
    if (!value) return access.status('Enter a name for the preset.');
    try {
      storeCustomPreset(value, access.committed());
      list();
      active = undefined;
      name.value = '';
      access.cancel();
      access.status('Custom preset saved.');
    } catch (error) { access.status(error.message); }
  });
  const remove = button(customTools, 'Delete custom preset', () => {
    if (!active?.custom) return;
    try {
      removeCustomPreset(active.name);
      active = undefined;
      list();
      access.cancel();
    } catch (error) { access.status(error.message); }
  });

  async function activate(read, all = false, message = '') {
    const source = access.layerKey();
    try {
      const recipe = await read();
      await prepareDevelopMasks(recipe);
      if (source !== access.layerKey()) return;
      if (all) await access.applyAll(recipe);
      else access.replace(recipe, true);
      if (message) access.status(message);
    } catch (error) { access.status(error.message); }
  }

  const json = filePicker(group, '.json', ([file]) => activate(async () => {
    if (file.size > 16_000_000) throw new Error('The editing recipe exceeds the supported file size.');
    return readEditingRecipe(await file.text()).recipe;
  }, false, 'Editing recipe imported.'));
  const clipboard = toolbar(group);
  const copy = button(clipboard, 'Copy settings', () => {
    try { copyDevelopRecipe(access.committed()); access.status('Editing settings copied.'); }
    catch (error) { access.status(error.message); }
  });
  const paste = button(clipboard, 'Paste settings', () => void activate(pasteDevelopRecipe, false, 'Editing settings pasted.'));
  const importRecipe = button(clipboard, 'Import recipe', () => json.click());
  const exportRecipe = button(clipboard, 'Export recipe', () => {
    const json = stringifyEditingRecipe(access.committed(), access.layerName());
    void access.saveFile(new Blob([json], { type: 'application/json' }), 'forma-photo-recipe.json');
  });

  const batch = filePicker(group, access.sourceFileTypes, files => access.batch(files,
    active ? recipeAtIntensity(active.recipe, intensityValue) : access.committed()), true);
  const batchButton = button(toolbar(group), 'Batch export photos…', () => batch.click());
  list();

  return function sync(_, available) {
    thumbnails();
    intensity.sync(intensityValue, !available || !active);
    for (const { preset, item } of presets) {
      item.disabled = !available;
      item.setAttribute('aria-pressed', String(preset === active));
    }
    for (const item of [name, save, copy, paste, importRecipe, exportRecipe, batchButton]) item.disabled = !available;
    apply.disabled = cancel.disabled = applyAll.disabled = !available || !active;
    remove.disabled = !available || !active?.custom;
    description.textContent = active?.description ?? '';
  };
}
