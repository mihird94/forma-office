import { prepareDevelopMasks } from './develop-masks.js';
import { buildPreview } from './develop-preview-frame.js';
import DevelopPreviewWorker from './develop-preview-worker.js?worker&inline';

export function previewRenderer(publish, onError) {
  let worker;
  try {
    if (typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && typeof createImageBitmap === 'function') {
      worker = new DevelopPreviewWorker();
    }
  } catch {
    worker = undefined;
  }
  let sequence = 0;
  let active;
  let pending;
  let workerSource;
  let failed = false;
  let timeout;

  function fail() {
    if (!worker) return;
    clearTimeout(timeout);
    worker.terminate();
    worker = undefined;
    failed = true;
    if (active && !pending) pending = active;
    active = undefined;
    pump();
  }

  if (worker) {
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data: frame }) => {
      clearTimeout(timeout);
      if (frame.error) { fail(); return; }
      const request = active;
      active = undefined;
      if (request && request.id === sequence) publish(request, frame, 'worker');
      else {
        frame.output?.close();
        frame.mask?.close();
      }
      pump();
    };
  }

  function pump() {
    if (active || !pending) return;
    const request = pending;
    pending = undefined;
    active = request;
    if (worker) {
      const instance = worker;
      const withSource = workerSource !== request.sourceKey;
      timeout = setTimeout(fail, 3000);
      const send = bitmap => {
        if (instance !== worker || active !== request) { bitmap?.close(); return; }
        workerSource = request.sourceKey;
        const { recipe, sourceWidth, clipping } = request;
        try { instance.postMessage({ recipe, sourceWidth, clipping, bitmap }, bitmap ? [bitmap] : []); }
        catch { bitmap?.close(); fail(); }
      };
      if (withSource) {
        createImageBitmap(request.source).then(send).catch(fail);
      } else send();
      return;
    }
    // Older WebKit builds can still use the same reduced-resolution renderer.
    requestAnimationFrame(async () => {
      try {
        await prepareDevelopMasks(request.recipe);
        if (request.id === sequence) publish(request,
          buildPreview(request.source, request.recipe, request.sourceWidth, request.clipping), failed ? 'fallback' : 'canvas');
      } catch (error) {
        if (request.id === sequence) onError(error);
      } finally {
        active = undefined;
        pump();
      }
    });
  }

  return request => {
    pending = { ...request, id: ++sequence };
    pump();
  };
}
