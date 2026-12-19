import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PdfRedactAnnotation } from '../../types/pdf';
import { applyRedactionsToPdf } from './pdfEngine';

export async function renderRedactions(raw: Uint8Array, redactions: PdfRedactAnnotation[], pdfDoc: Pick<PDFDocumentProxy, 'getPage'> | null) {
  const byPage = new Map<number, PdfRedactAnnotation[]>();
  for (const r of redactions) {
    const list = byPage.get(r.pageIndex);
    if (list) list.push(r);
    else byPage.set(r.pageIndex, [r]);
  }

  const rasterizedPages = new Map<number, { pngBytes: Uint8Array; width: number; height: number }>();
  if (pdfDoc && typeof document !== 'undefined') {
    for (const [pageIdx, pageRedactions] of byPage.entries()) {
      try {
        const page = await pdfDoc.getPage(pageIdx + 1);
        const baseVp = page.getViewport({ scale: 1 });
        const scale = 2.0;
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

        // Paint solid opaque black boxes over redacted regions so no pixel or text survives
        ctx.fillStyle = '#000000';
        for (const r of pageRedactions) {
          const left = Math.floor(r.x * canvas.width);
          const top = Math.floor(r.y * canvas.height);
          ctx.fillRect(
            left, top,
            Math.ceil((r.x + r.width) * canvas.width) - left,
            Math.ceil((r.y + r.height) * canvas.height) - top
          );
        }

        const pngBlob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/png')
        );
        if (pngBlob) {
          const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
          rasterizedPages.set(pageIdx, {
            pngBytes,
            width: baseVp.width,
            height: baseVp.height,
          });
        }
      } catch {
        throw new Error(`Could not render page ${pageIdx + 1}. No redactions applied.`);
      }
    }
  }

  const nextBytes = await applyRedactionsToPdf(raw, redactions, rasterizedPages);
  return { nextBytes, byPage };
}
