export function developSurface() {
  return typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
}

export async function decodeMaskImage(data) {
  if (typeof document === 'undefined') return createImageBitmap(await (await fetch(data)).blob());
  const image = new Image();
  image.src = data;
  await image.decode();
  return image;
}
