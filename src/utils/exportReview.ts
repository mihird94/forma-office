import type { CanvasData } from '../types/canvas';
import type { FormaDocument } from '../types/document';
import type { PresentationData } from '../types/slides';
import type { WorkbookData } from '../types/spreadsheet';
import { fileChoice } from './fileChoice';

export async function sheetFormat<T extends string>(wb: WorkbookData, format: T) {
  if (format !== 'csv' && format !== 'tsv') return format;
  const sheet = wb.sheets.find(s => s.id === wb.activeSheetId) ?? wb.sheets[0];
  const formulas = Object.values(sheet.cells).filter(c => c.raw.trimStart().startsWith('=')).length;
  if (wb.sheets.length === 1 && !formulas) return format;
  const choice = await fileChoice('Save workbook or active sheet?',
    `${format.toUpperCase()} saves only “${sheet.name}” from ${wb.sheets.length} sheet(s).${formulas ? ` It replaces ${formulas} formula(s) with their values.` : ''} XLSX keeps sheets and formulas.`,
    { flat: `Save ${format.toUpperCase()}`, full: 'Save XLSX…' });
  return choice === 'full' ? 'xlsx' as const : choice ? format : null;
}

export async function reviewDocument(doc: FormaDocument, format: string) {
  const open = doc.comments?.filter(c => !c.resolved).length ?? 0;
  const warnings: string[] = [];
  if (open) warnings.push(`${open} unresolved comment(s).`);
  if (doc.comments?.length && format !== 'docx' && !(format === 'html' && doc.rawHtmlSource !== undefined)) {
    warnings.push('This format omits review comments. DOCX keeps text comments.');
  } else if (doc.comments?.some(c => c.pin) && format === 'docx') {
    warnings.push('Word keeps comment text but omits visual pin coordinates.');
  }
  if (doc.html.includes('data-forma-canvas') && format !== 'docx') warnings.push('Diagram refresh links may be lost. DOCX keeps Forma links.');
  return !warnings.length || Boolean(await fileChoice('Review document export', warnings.join(' '), { save: `Save ${format.toUpperCase()}` }));
}

export async function reviewDeck(deck: PresentationData, format: string) {
  const names = new Set(deck.slides.flatMap(s => s.elements.filter(e => e.linkedCanvasId).map(e => e.linkedCanvasTitle || 'Canvas')));
  if (!names.size || format === 'pptx') return true;
  return Boolean(await fileChoice('Save static diagrams?',
    `${[...names].join(', ')} will become snapshots. PPTX keeps refresh links for Forma.`, { save: `Save ${format.toUpperCase()}` }));
}

export async function canvasFormat<T extends string>(board: CanvasData, format: T) {
  const unsupported = board.elements.some(el => el.kind === 'image' &&
    !/^data:image\/(png|jpeg|gif|webp);base64,/i.test(el.src ?? ''));
  const sticky = board.elements.some(el => el.kind === 'sticky');
  if (format !== 'excalidraw' || (!unsupported && !sticky)) return format;
  const choice = await fileChoice<string>('Check Excalidraw compatibility',
    unsupported ? 'Some images cannot be embedded in Excalidraw. Save the complete board as a Forma Canvas file.' :
      'Sticky notes become rounded rectangles with text. A Forma Canvas file keeps the original notes.',
    unsupported ? { native: 'Save .fcanvas…' } : { convert: 'Convert notes', native: 'Save .fcanvas…' });
  return choice === 'native' ? 'fcanvas' as const : choice ? format : null;
}
