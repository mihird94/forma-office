import { describe, expect, it, vi } from 'vitest';
import { createSampleDocument } from '../engine/document/sampleDocs';
import { exportDocumentToDocx, importDocumentFromDocx } from '../engine/document/formats/docxCodec';
import { createPresentationFromTemplate } from '../engine/slides/slideTemplates';
import { exportPresentationToPptx, importPresentationFromPptx } from '../engine/slides/formats/pptxCodec';
import { createBlankWorkbook, createBlankSheet } from '../engine/spreadsheet/workbookOps';
import { createBlankCanvas } from '../engine/canvas/canvasTemplates';
import { canvasFormat, reviewDeck, reviewDocument, sheetFormat } from '../utils/exportReview';
import { fileChoice } from '../utils/fileChoice';
import { FastZip } from '../utils/fastZip';
vi.mock('../utils/fileChoice', () => ({ fileChoice: vi.fn() }));
const pic = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

describe('Interchange and export choices', () => {
  it('preserves the selected repeated quote, resolution and Canvas diagram in DOCX', async () => {
    const doc = createSampleDocument();
    doc.html = `<p>Review here. <b>Review</b> here.</p><p><img data-forma-canvas="board:Map" src="${pic}" /></p>`;
    doc.comments = [{ id: 'review', author: 'A', text: 'One\nTwo', resolved: true, createdAt: Date.now(), quote: 'Review here', occurrence: 1 }];
    const bytes = await exportDocumentToDocx(doc);
    const zip = FastZip.load(bytes);
    expect(zip.readText('word/_rels/document.xml.rels')).toContain('commentsExtended');
    const loaded = await importDocumentFromDocx(bytes);
    expect(loaded.comments?.[0]).toMatchObject({ text: 'One\nTwo', author: 'A', resolved: true, quote: 'Review here', occurrence: 1 });
    expect(loaded.html).toContain('data-forma-canvas="board:Map"');
    expect(loaded.html).toContain('here.');
    doc.comments[0].resolved = false;
    vi.mocked(fileChoice).mockResolvedValueOnce(null);
    expect(await reviewDocument(doc, 'docx')).toBe(false);
  });
  it('restores a linked diagram, geometry and notes from PPTX', async () => {
    const deck = createPresentationFromTemplate('pitch');
    const image = { id: 'a', kind: 'image' as const, src: pic, linkedCanvasId: 'board', linkedCanvasTitle: 'Launch: Q1', x: 30, y: 50, width: 300, height: 150 };
    deck.slides[0].elements = [image];
    const loaded = await importPresentationFromPptx(await exportPresentationToPptx(deck));
    expect(loaded.slides[0].elements[0]).toMatchObject({ linkedCanvasId: 'board', linkedCanvasTitle: 'Launch: Q1' });
    expect(loaded.slides[0].elements[0].width).toBeCloseTo(300, 1);
    expect(loaded.slides[0].notes).toContain('company vision');
    vi.mocked(fileChoice).mockResolvedValueOnce(null);
    expect(await reviewDeck(deck, 'pdf')).toBe(false);
  });
  it('offers lossless alternatives only when the export needs them', async () => {
    const wb = createBlankWorkbook('Test');
    expect(await sheetFormat(wb, 'csv')).toBe('csv');
    wb.sheets[0].cells.A1 = { raw: '=1+2' };
    vi.mocked(fileChoice).mockResolvedValueOnce('full');
    expect(await sheetFormat(wb, 'tsv')).toBe('xlsx');
    wb.sheets.push(createBlankSheet('Others'));
    vi.mocked(fileChoice).mockResolvedValueOnce(null);
    expect(await sheetFormat(wb, 'csv')).toBeNull();
    const board = createBlankCanvas('Map');
    board.elements.push({ kind: 'image', id: 'a', x: 0, y: 0, width: 20, height: 20, src: 'data:image/bmp;base64,AAAA' });
    vi.mocked(fileChoice).mockResolvedValueOnce('native');
    expect(await canvasFormat(board, 'excalidraw')).toBe('fcanvas');
  });
});
