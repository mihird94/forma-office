import { prepareDevelopMasks } from './develop-masks.js';
import { buildPreview } from './develop-preview-frame.js';

let source;
self.onmessage = async ({ data }) => {
  try {
    if (data.bitmap) {
      source?.close();
      source = data.bitmap;
    }
    await prepareDevelopMasks(data.recipe);
    const frame = buildPreview(source, data.recipe, data.sourceWidth, data.clipping);
    frame.output = frame.output.transferToImageBitmap();
    if (frame.mask) frame.mask = frame.mask.transferToImageBitmap();
    self.postMessage(frame, frame.mask ? [frame.output, frame.mask] : [frame.output]);
  } catch (error) {
    self.postMessage({ error: error.message || String(error) });
  }
};
