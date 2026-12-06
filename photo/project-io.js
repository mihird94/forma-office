import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const MAX_ARCHIVE_BYTES = 260_000_000;
const CHUNK_SIZE = 0x8000;

const mimeExtensions = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tiff',
};

function base64ToBytes(encoded) {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE));
  }
  return btoa(binary);
}

function safeAssetKey(key) {
  if (typeof key !== 'string' || !key || key.startsWith('/') || key.includes('..')) {
    throw new Error('Invalid project asset entry.');
  }
  return key;
}

export function encodeProjectArchive(doc) {
  const files = {};
  const clone = { ...doc, archiveVersion: 1 };

  if (Array.isArray(doc.data)) {
    clone.data = doc.data.map(entry => {
      if (typeof entry?.data !== 'string') return entry;
      const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(entry.data);
      if (!match) return entry;
      const mime = match[1].toLowerCase();
      const ext = mimeExtensions[mime] ?? 'bin';
      const assetPath = `layers/${entry.id}.${ext}`;
      files[assetPath] = [base64ToBytes(match[2]), { level: 0 }];
      return { id: entry.id, $asset: assetPath, mime };
    });
  }

  if (doc.originalPhotos && Array.isArray(doc.originalPhotos.assets)) {
    clone.originalPhotos = {
      ...doc.originalPhotos,
      assets: doc.originalPhotos.assets.map((asset, index) => {
        if (!asset || typeof asset.encoded !== 'string') return asset;
        const assetPath = `originals/${index}.bin`;
        files[assetPath] = [base64ToBytes(asset.encoded), { level: 0 }];
        return { name: asset.name, $asset: assetPath };
      }),
    };
  }

  files['project.json'] = [strToU8(JSON.stringify(clone)), { level: 6 }];
  return zipSync(files);
}

export function decodeProjectArchive(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  if (!isZip) {
    return JSON.parse(strFromU8(bytes));
  }

  let totalBytes = 0;
  const entries = unzipSync(bytes, {
    filter(file) {
      safeAssetKey(file.name);
      totalBytes += file.originalSize || 0;
      if (totalBytes > MAX_ARCHIVE_BYTES) {
        throw new Error('The project archive exceeds the supported uncompressed size.');
      }
      return true;
    },
  });

  if (!entries['project.json']) {
    throw new Error('Project archive is missing project.json.');
  }
  const project = JSON.parse(strFromU8(entries['project.json']));
  delete project.archiveVersion;

  if (Array.isArray(project.data)) {
    project.data = project.data.map(entry => {
      if (!entry?.$asset) return entry;
      const key = safeAssetKey(entry.$asset);
      const assetBytes = entries[key];
      if (!assetBytes) throw new Error('A project image layer is missing from the archive.');
      const mime = typeof entry.mime === 'string' && /^image\/[a-z0-9.+-]+$/i.test(entry.mime)
        ? entry.mime : 'image/png';
      return { id: entry.id, data: `data:${mime};base64,${bytesToBase64(assetBytes)}` };
    });
  }

  if (project.originalPhotos && Array.isArray(project.originalPhotos.assets)) {
    project.originalPhotos.assets = project.originalPhotos.assets.map(asset => {
      if (!asset?.$asset) return asset;
      const key = safeAssetKey(asset.$asset);
      const assetBytes = entries[key];
      if (!assetBytes) throw new Error('A preserved original photo is missing from the archive.');
      return { name: asset.name, encoded: bytesToBase64(assetBytes) };
    });
  }

  return project;
}
