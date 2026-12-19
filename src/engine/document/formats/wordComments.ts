import type { DocComment } from '../../../types/document';
import { FastZip } from '../../../utils/fastZip';
import { uid } from '../../spreadsheet/workbookOps';

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const w15 = 'http://schemas.microsoft.com/office/word/2012/wordml';
const xml = (raw: string) => new DOMParser().parseFromString(raw, 'application/xml');
const serialize = (doc: Document) => new XMLSerializer().serializeToString(doc);
const elements = (doc: Document | Element, tag: string) => Array.from(doc.getElementsByTagNameNS('*', tag));
const attr = (el: Element | undefined, name: string) =>
  Array.from(el?.attributes ?? []).find(a => a.localName === name)?.value ?? '';

export function readWordComments(zip: FastZip): DocComment[] {
  const raw = zip.readText('word/comments.xml');
  if (!raw) return [];
  const comments = elements(xml(raw), 'comment');
  if (!comments.length) return [];
  const extended = xml(zip.readText('word/commentsExtended.xml') ?? '<root/>');
  const resolved = new Set(elements(extended, 'commentEx').filter(el =>
    ['1', 'true'].includes(attr(el, 'done'))).map(el => attr(el, 'paraId')));
  const ranges = new Map<string, { start: number; end?: number }>();
  let text = '';
  for (const el of elements(xml(zip.readText('word/document.xml') ?? '<root/>'), '*')) {
    const id = attr(el, 'id');
    if (el.localName === 'commentRangeStart') ranges.set(id, { start: text.length });
    if (el.localName === 'commentRangeEnd' && ranges.has(id)) ranges.get(id)!.end = text.length;
    if (el.localName === 't') text += el.textContent;
  }
  return comments.map(el => {
    const range = ranges.get(attr(el, 'id'));
    const quote = range?.end !== undefined ? text.slice(range.start, range.end) : '';
    const paragraphs = elements(el, 'p');
    return {
      id: uid('cmt'), author: attr(el, 'author') || 'Reviewer',
      text: paragraphs.map(p => elements(p, 't').map(t => t.textContent).join('')).join('\n'),
      quote: quote || undefined,
      occurrence: quote && range ? text.slice(0, range.start).split(quote).length - 1 : undefined,
      resolved: resolved.has(attr(paragraphs.at(-1), 'paraId')),
      createdAt: Date.parse(attr(el, 'date')) || Date.now(),
    };
  });
}

// Split only the boundary runs so formatting survives comments spanning styled text.
function boundary(doc: Document, position: number, marker: Element, end: boolean) {
  let offset = 0;
  for (const node of elements(doc, 't')) {
    const value = node.textContent ?? '';
    const run = node.parentElement;
    const cut = position - offset;
    offset += value.length;
    if (!run || run.localName !== 'r' || cut < 0 || cut > value.length || (!end && cut === value.length)) continue;
    if (cut === 0) run.before(marker);
    else if (cut === value.length) run.after(marker);
    else {
      const tail = run.cloneNode(true) as Element;
      const rest = elements(tail, 't')[0];
      rest.textContent = value.slice(cut);
      node.textContent = value.slice(0, cut);
      for (const t of [node, rest]) t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
      run.after(marker, tail);
    }
    return;
  }
  elements(doc, 'p')[0]?.append(marker);
}

export function anchorWordComments(bytes: ArrayBuffer, comments: DocComment[]): Uint8Array {
  const zip = FastZip.load(bytes);
  const doc = xml(zip.readText('word/document.xml')!);
  const text = elements(doc, 't').map(t => t.textContent).join('');
  const commentXml = xml(zip.readText('word/comments.xml')!);
  const records = elements(commentXml, 'comment');
  const extended = xml(`<w15:commentsEx xmlns:w15="${w15}"/>`);
  comments.forEach((comment, index) => {
    const quote = comment.quote || '';
    let start = quote ? text.indexOf(quote) : -1;
    for (let n = 0; n < (comment.occurrence ?? 0) && start >= 0; n++) {
      start = text.indexOf(quote, start + quote.length);
    }
    const marker = (name: string) => {
      const node = doc.createElementNS(w, 'w:' + name);
      node.setAttributeNS(w, 'w:id', String(index));
      return node;
    };
    const ref = doc.createElementNS(w, 'w:r');
    ref.append(marker('commentReference'));
    if (start < 0) elements(doc, 'p')[0]?.append(ref);
    else {
      const end = marker('commentRangeEnd');
      boundary(doc, start + quote.length, end, true);
      end.after(ref);
      boundary(doc, start, marker('commentRangeStart'), false);
    }
    const para = elements(records[index], 'p').at(-1)!;
    const paraId = (index + 1).toString(16).padStart(8, '0');
    para.setAttributeNS('http://schemas.microsoft.com/office/word/2010/wordml', 'w14:paraId', paraId);
    const ex = extended.createElementNS(w15, 'w15:commentEx');
    ex.setAttributeNS(w15, 'w15:paraId', paraId);
    ex.setAttributeNS(w15, 'w15:done', comment.resolved ? '1' : '0');
    extended.documentElement.append(ex);
  });
  zip.writeText('word/comments.xml', serialize(commentXml));
  zip.writeText('word/document.xml', serialize(doc));
  zip.writeText('word/commentsExtended.xml', serialize(extended));
  const rels = 'word/_rels/document.xml.rels';
  zip.writeText(rels, zip.readText(rels)!.replace('</Relationships>',
    '<Relationship Id="rFormaCommentsEx" Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Target="commentsExtended.xml"/></Relationships>'));
  zip.writeText('[Content_Types].xml', zip.readText('[Content_Types].xml')!.replace('</Types>',
    '<Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml"/></Types>'));
  return zip.toUint8Array();
}
