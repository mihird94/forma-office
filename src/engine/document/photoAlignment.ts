import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import type { EditorState } from '@tiptap/pm/state';

export interface PhotoSection {
  label: string;
  end: number;
}

export interface PhotoPassage {
  section: number;
  text: string;
}

function label(text: string): string {
  return text.length <= 58 ? text : `${text.slice(0, 55).trimEnd()}…`;
}

export function photoAlignmentSections(doc: ProseMirrorNode): {
  sections: PhotoSection[];
  passages: PhotoPassage[];
} {
  const groups: { heading: string; body: string[]; end: number }[] = [];
  let heading: typeof groups[number] | undefined;
  doc.forEach((node, offset) => {
    const text = node.textBetween(0, node.content.size, ' ').replace(/\s+/g, ' ').trim();
    const end = offset + node.nodeSize;
    if (node.type.name === 'heading' && text) {
      heading = { heading: text, body: [], end };
      groups.push(heading);
    } else if (text) {
      if (heading) {
        heading.body.push(text);
        heading.end = end;
      } else {
        groups.push({ heading: '', body: [text], end });
      }
    } else if (node.type.name === 'image' && groups.length) {
      groups[groups.length - 1].end = end;
    }
  });
  if (groups.length > 96) throw new Error('Align photos in a document with up to 96 sections or untitled paragraphs at a time.');

  const sections = groups.map(group => ({ label: label(group.heading || group.body[0]), end: group.end }));
  const windows = groups.map((group, section) => {
    const heading = group.heading.slice(0, 120);
    const text = group.body.join(' ');
    const excerpts = Math.min(120, Math.max(1, Math.ceil((text.length - 65) / 425)));
    return Array.from({ length: excerpts }, (_, i) => ({
      section,
      text: [heading, text.slice(i * 425, i * 425 + 490)].filter(Boolean).join('. '),
    }));
  });
  const passages: PhotoPassage[] = [];
  // Give all sections coverage before adding more excerpts from longer sections.
  const depth = Math.max(0, ...windows.map(items => items.length));
  for (let level = 0; level < depth && passages.length < 120; level++) {
    for (const items of windows) {
      if (items[level]) passages.push(items[level]);
      if (passages.length === 120) break;
    }
  }
  return { sections, passages };
}

function similarity(a: readonly number[], b: readonly number[]): number {
  if (!a.length || a.length !== b.length) return -Infinity;
  let dot = 0;
  let squareA = 0;
  let squareB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    squareA += a[i] ** 2;
    squareB += b[i] ** 2;
  }
  return squareA > 0 && squareB > 0 ? dot / Math.sqrt(squareA * squareB) : -Infinity;
}

export function suggestPhotoPlacement(
  photo: readonly number[],
  passages: readonly PhotoPassage[],
  vectors: readonly (readonly number[])[],
): { section: number | null; ambiguous: boolean } {
  const scores = new Map<number, number>();
  passages.forEach(({ section }, index) => {
    const score = similarity(photo, vectors[index] ?? []);
    if (Number.isFinite(score)) scores.set(section, Math.max(score, scores.get(section) ?? -Infinity));
  });
  const [best, next] = [...scores].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  if (!best) return { section: null, ambiguous: true };
  return { section: best[0], ambiguous: Boolean(next && best[1] - next[1] < 0.025) };
}

export function insertAlignedPhotos(
  state: EditorState,
  sections: readonly PhotoSection[],
  placements: readonly { alt: string; src: string; section: number }[],
) {
  const insertions = new Map<number, ProseMirrorNode[]>();
  for (const { alt, src, section } of placements) {
    const pos = sections[section].end;
    const images = insertions.get(pos) ?? [];
    images.push(state.schema.nodes.image.create({ alt, src }));
    insertions.set(pos, images);
  }
  const transaction = closeHistory(state.tr);
  for (const [pos, images] of [...insertions].sort((a, b) => b[0] - a[0])) transaction.insert(pos, images);
  return transaction;
}
