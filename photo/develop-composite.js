import { hasDevelopSettings, normalizeRecipe } from './develop-recipe.js';
import { renderDeveloped } from './develop-render.js';

export function loadDevelopRecipes(project) {
  const develop = project.develop;
  for (const layer of project.layers) delete layer._formaDevelop;
  if (develop === undefined) return;
  if (develop?.version !== 1 || !develop.layers || typeof develop.layers !== 'object' || Array.isArray(develop.layers)) {
    throw new Error('Unsupported Develop recipe format.');
  }
  for (const layer of project.layers) {
    if (layer.type === 'image' && Object.hasOwn(develop.layers, layer.id)) {
      // miniPaint retains private layer keys in memory and omits them from its
      // own JSON. Forma writes the recipe explicitly alongside the source data.
      layer._formaDevelop = normalizeRecipe(develop.layers[layer.id]);
    }
  }
}

export function saveDevelopRecipes(project, layers) {
  const entries = layers.filter(layer => layer.type === 'image' && layer._formaDevelop)
    .map(layer => [layer.id, layer._formaDevelop]);
  if (entries.length) project.develop = { version: 1, layers: Object.fromEntries(entries) };
}

export function installDevelopCompositor(engine, config, history) {
  const previews = new WeakMap();
  const drawObject = engine.render_object.bind(engine);
  const drawObjects = engine.render_objects.bind(engine);
  let previewDepth = 0;
  let exportSurfaces;

  engine.render_objects = (ctx, ...args) => {
    const preview = ctx === engine.ctx || ctx === engine.ctx_preview;
    if (preview) previewDepth++;
    try { return drawObjects(ctx, ...args); }
    finally { if (preview) previewDepth--; }
  };

  engine.render_object = (ctx, layer, ...args) => {
    if (layer.type !== 'image' || !hasDevelopSettings(layer._formaDevelop)) {
      return drawObject(ctx, layer, ...args);
    }
    let surface = exportSurfaces?.get(layer.id);
    if (!surface && previewDepth && document.body.dataset.photoWorkspace !== 'develop'
        && !layer.link_canvas && layer.link?.complete && layer.link.naturalWidth) {
      const source = layer.link.src;
      const recipe = layer._formaDevelop;
      let cached = previews.get(layer.link);
      if (cached?.source !== source || cached?.recipe !== recipe) {
        surface = cached?.surface ?? document.createElement('canvas');
        renderDeveloped(surface, layer.link, recipe, 1200);
        cached = { source, recipe, surface };
        previews.set(layer.link, cached);
      }
      surface = cached.surface;
    }
    return drawObject(ctx, surface ? { ...layer, link_canvas: surface } : layer, ...args);
  };

  // The pinned miniPaint duplicate action strips private fields before queuing
  // the insert. Restore the recipe on the insert so redo duplicates it too.
  const doAction = history.do_action.bind(history);
  history.do_action = (action, ...args) => {
    const recipe = config.layer?._formaDevelop;
    const source = config.layer?._formaSource;
    if ((recipe || source) && action.action_id === 'duplicate_layer') {
      const insert = action.actions_to_do?.[0];
      if (insert?.settings) {
        if (recipe) insert.settings._formaDevelop = normalizeRecipe(recipe);
        if (source) insert.settings._formaSource = source;
      }
    }
    return doAction(action, ...args);
  };

  // All encoders take a snapshot synchronously before their asynchronous write.
  // Full-resolution surfaces are alive only while the export is composited.
  function withDevelopedLayers(action) {
    if (exportSurfaces) return action();
    const surfaces = new Map();
    try {
      for (const layer of engine.get_sorted_layers()) {
        if (layer.type !== 'image' || !hasDevelopSettings(layer._formaDevelop)) continue;
        const surface = document.createElement('canvas');
        surfaces.set(layer.id, surface);
        renderDeveloped(surface, layer.link_canvas ?? layer.link, layer._formaDevelop);
      }
      exportSurfaces = surfaces;
      return action();
    } finally {
      exportSurfaces = undefined;
      for (const surface of surfaces.values()) surface.width = surface.height = 1;
    }
  }

  // Merge and Flatten create new pixels, so bake the developed appearance
  // exactly once. Undo restores the source layers and their recipes.
  for (const name of ['merge', 'flatten']) {
    const module = engine.Base_gui.modules['layer/' + name];
    const apply = module[name].bind(module);
    module[name] = (...args) => withDevelopedLayers(() => apply(...args));
  }
  return withDevelopedLayers;
}
