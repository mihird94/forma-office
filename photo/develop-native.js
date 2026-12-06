const numeric = (value, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0;
const formats = new Set(['tiff16', 'png16', 'jpeg', 'hdr']);
const profiles = new Set(['srgb', 'p3', 'source']);
export const nativeRawExtensions = '.dng,.cr2,.cr3,.nef,.nrw,.arw,.raf,.rw2,.orf,.pef,.srw,.iiq,.3fr,.dcr,.erf,.mos,.mrw,.raw,.rwl,.sr2,.x3f';
const rawExtensions = new Set(nativeRawExtensions.split(','));
export const isRawSource = name => rawExtensions.has(name.slice(name.lastIndexOf('.')).toLowerCase());

export function normalizeNativeSettings(input) {
  return {
    exposure: numeric(input?.exposure, -5, 5),
    temperature: numeric(input?.temperature, -3000, 3000),
    tint: numeric(input?.tint, -100, 100),
    luminanceNoise: input?.luminanceNoise == null ? null : numeric(input.luminanceNoise, 0, 1),
    colorNoise: input?.colorNoise == null ? null : numeric(input.colorNoise, 0, 1),
    highlightRecovery: input?.highlightRecovery === true,
    lensCorrection: input?.lensCorrection !== false,
    optics: numeric(input?.optics, -1, 1),
    profile: profiles.has(input?.profile) ? input.profile : 'source',
    format: formats.has(input?.format) ? input.format : 'tiff16',
    stripMetadata: input?.stripMetadata === true,
    removeLocation: input?.removeLocation !== false,
  };
}

function safeSource(input) {
  if (!input || typeof input.name !== 'string' || typeof input.encoded !== 'string' ||
      input.encoded.length < 4 || input.encoded.length > 220_000_000) return undefined;
  return { name: input.name.slice(0, 250), encoded: input.encoded };
}

export function originalPhoto(name, dataUrl) {
  const match = /^data:[^,]*;base64,/.exec(dataUrl);
  return match ? safeSource({ name, encoded: dataUrl.slice(match[0].length) }) : undefined;
}

export function loadOriginalPhotos(project) {
  const originals = project.originalPhotos;
  for (const layer of project.layers) delete layer._formaSource;
  if (!originals) return;
  if (originals.version !== 1 || !Array.isArray(originals.assets) || !originals.layers ||
      typeof originals.layers !== 'object' || Array.isArray(originals.layers)) {
    throw new Error('Unsupported original photo data.');
  }
  const assets = originals.assets.map(safeSource);
  for (const layer of project.layers) {
    if (layer.type !== 'image' || !Object.hasOwn(originals.layers, layer.id)) continue;
    const index = originals.layers[layer.id];
    if (!Number.isSafeInteger(index) || !assets[index]) throw new Error('A preserved original photo is missing.');
    layer._formaSource = assets[index];
  }
}

export function saveOriginalPhotos(project, layers) {
  const assets = [];
  const indices = new Map();
  const links = {};
  for (const layer of layers) {
    if (layer.type !== 'image' || !layer._formaSource) continue;
    const original = layer._formaSource;
    if (!indices.has(original)) {
      indices.set(original, assets.length);
      assets.push(original);
    }
    links[layer.id] = indices.get(original);
  }
  if (assets.length) project.originalPhotos = { version: 1, assets, layers: links };
}

export function connectNativePhoto(bridge) {
  if (!bridge) return null;
  let registrations = new WeakMap();
  function identify() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
  }

  async function register(source) {
    if (!registrations.has(source)) {
      const id = identify();
      const pending = bridge.postMessage({ action: 'native-register', id, data: source.encoded })
        .then(json => ({ id, info: JSON.parse(json) }));
      registrations.set(source, pending);
      pending.catch(() => registrations.delete(source));
    }
    return registrations.get(source);
  }

  const mergeDevelop = (settings, purpose, develop) =>
    develop && purpose !== 'compose' ? { ...settings, develop } : settings;

  return {
    async clear() {
      registrations = new WeakMap();
      await bridge.postMessage({ action: 'native-clear' });
    },
    async info(source) { return (await register(source)).info; },
    async decode(source, purpose) {
      const data = source.encoded;
      const settings = JSON.stringify(normalizeNativeSettings());
      const base64 = await bridge.postMessage({ action: 'native-decode', data, purpose, settings });
      return `data:image/png;base64,${base64}`;
    },
    async render(source, settings, purpose, develop) {
      const { id } = await register(source);
      const payload = mergeDevelop(settings, purpose, develop);
      const base64 = await bridge.postMessage({ action: 'native-render', id, purpose, settings: JSON.stringify(payload) });
      return `data:image/${purpose !== 'compose' && settings.format === 'hdr' ? 'heic' : 'png'};base64,${base64}`;
    },
    async export(source, settings, develop) {
      const { id } = await register(source);
      const ext = { tiff16: 'tiff', png16: 'png', jpeg: 'jpg', hdr: 'heic' }[settings.format];
      const name = (source.name.replace(/\.[^.]+$/, '') || 'Photo') + '-developed.' + ext;
      const payload = mergeDevelop(settings, 'export', develop);
      return bridge.postMessage({ action: 'native-export', id, settings: JSON.stringify(payload), name });
    },
  };
}
