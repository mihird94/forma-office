import { Editor } from '@tiptap/core';
import Image from '@tiptap/extension-image';
import StarterKit from '@tiptap/starter-kit';
import { describe, expect, it } from 'vitest';
import { insertAlignedPhotos, photoAlignmentSections, suggestPhotoPlacement } from '../engine/document/photoAlignment';

describe('photo alignment', () => {
  it('places photos after their sections as one undoable edit without changing the document text', () => {
    const original = '<p>Travel notes</p><h2>Paris</h2><p>We walked under the Eiffel Tower.</p><p>We stayed until dusk.</p><h2>Seychelles</h2><p>Palm trees lined the shore.</p>';
    const editor = new Editor({ extensions: [StarterKit, Image], content: original });
    try {
      const { sections, passages } = photoAlignmentSections(editor.state.doc);
      expect(sections.map(section => section.label)).toEqual(['Travel notes', 'Paris', 'Seychelles']);
      expect(passages[1].text).toContain('We stayed until dusk.');
      editor.view.dispatch(insertAlignedPhotos(editor.state, sections, [
        { alt: 'Palm trees', src: '/beach.jpg', section: 2 },
        { alt: 'Eiffel Tower', src: '/tower.jpg', section: 1 },
        { alt: 'Paris at dusk', src: '/paris.jpg', section: 1 },
      ]));
      expect(editor.getHTML()).toBe(original
        .replace('<h2>Seychelles', '<img src="/tower.jpg" alt="Eiffel Tower"><img src="/paris.jpg" alt="Paris at dusk"><h2>Seychelles')
        + '<img src="/beach.jpg" alt="Palm trees">');
      editor.commands.undo();
      expect(editor.getHTML()).toBe(original);
    } finally { editor.destroy(); }
  });

  it('compares distinct sections when judging ambiguity', () => {
    const passages = [
      { section: 0, text: 'Street' },
      { section: 0, text: 'Building' },
      { section: 1, text: 'Beach' },
    ];
    expect(suggestPhotoPlacement([1, 0], passages, [[1, 0], [1, 0], [0, 1]])).toEqual({ section: 0, ambiguous: false });
    expect(suggestPhotoPlacement([1, 1], passages, [[1, 0], [1, 0], [0, 1]])).toEqual({ section: 0, ambiguous: true });
    expect(suggestPhotoPlacement([0, 0], passages, [[1, 0], [1, 0], [0, 1]])).toEqual({ section: null, ambiguous: true });
  });
});
