import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjs from 'pdfjs-dist';
import { WorkerMessageHandler } from 'pdfjs-dist/build/pdf.worker.mjs';
import { renderRedactions } from '../../src/engine/pdf/renderRedactions';

window.pdfjsWorker = { WorkerMessageHandler };
window.testRedaction = async () => {
  window.step = 'const doc =';
  const doc = await PDFDocument.create();
  doc.setTitle('PRIVATE-TITLE');
  const first = doc.addPage([400, 600]);
  first.setCropBox(20, 30, 360, 540);
  first.setRotation(degrees(90));
  first.drawText('MASK-ROTATED', { x: 105, y: 250, size: 12 });
  const field = doc.getForm().createTextField('private');
  field.setText('MASK-FORM');
  field.addToPage(first, { x: 100, y: 290, width: 130, height: 28 });
  doc.addPage([400, 600]).drawText('MASK-SECOND', { x: 120, y: 300 });
  doc.addPage([400, 600]).drawText('KEEP-PUBLIC', { x: 120, y: 300 });
  window.step = 'const raw =';
  const raw = await doc.save();
  window.step = 'const source =';
  const task = pdfjs.getDocument({ data: raw.slice() });
  const source = await task.promise;
  const marks = [0, 1].map(pageIndex => ({ pageIndex, type: 'redact', x: .1, y: .1, width: .8, height: .8 }));
  window.step = 'let failed =';
  let failed = false;
  try {
    await renderRedactions(raw, marks, { getPage: n => n === 2 ? Promise.reject(new Error('test')) : source.getPage(n) });
  } catch (err) { failed = err.message.includes('No redactions applied'); }
  if (!failed) throw new Error('Partial render did not abort');
  window.step = 'const {nextBytes}';
  const {nextBytes} = await renderRedactions(raw, marks, source);
  window.step = 'await task.destroy()';
  await task.destroy();
  let data = '';
  for (let i = 0; i < nextBytes.length; i += 8192) data += String.fromCharCode(...nextBytes.subarray(i, i + 8192));
  return btoa(data);
};
