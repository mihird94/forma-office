import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/react';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Images, X } from 'lucide-react';
import { embedPhotoPassages, embedPlacementPhoto } from '../../storage/aiSemanticStore';
import {
  insertAlignedPhotos,
  photoAlignmentSections,
  suggestPhotoPlacement,
  type PhotoSection,
} from '../../engine/document/photoAlignment';

type Placement = {
  name: string;
  src?: string;
  target: number | null;
  suggestion?: number;
  error?: string;
};

interface Review {
  source: ProseMirrorNode;
  sections: PhotoSection[];
  photos: Placement[];
}

export function PhotoAlignmentPanel({ editor, onClose, onInserted }: {
  editor: Editor;
  onClose: () => void;
  onInserted: (count: number) => void;
}) {
  const [review, setReview] = useState<Review>();
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const work = useRef<AbortController>();
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => work.current?.abort(), []);

  const stale = Boolean(review && !editor.state.doc.eq(review.source));
  const selected = review?.photos.filter(photo => photo.src && photo.target !== null).length ?? 0;

  async function analyze(files: File[]) {
    work.current?.abort();
    const job = new AbortController();
    work.current = job;
    setReview(undefined);
    setError('');
    try {
      if (files.length > 40) throw new Error('Choose up to 40 photos at a time.');
      const source = editor.state.doc;
      const { passages, sections } = photoAlignmentSections(source);
      if (!passages.length) throw new Error('Add some text to the document before aligning photos.');
      setProgress('Reading the document with EmbeddingGemma 2…');
      const vectors = await embedPhotoPassages(passages.map(passage => passage.text), job.signal);
      const photos: Placement[] = [];
      for (const [index, file] of files.entries()) {
        job.signal.throwIfAborted();
        setProgress(`Matching photo ${index + 1} of ${files.length}…`);
        try {
          const { vector, src } = await embedPlacementPhoto(file);
          const { section, ambiguous } = suggestPhotoPlacement(vector, passages, vectors);
          photos.push({ name: file.name, src, target: ambiguous ? null : section, suggestion: ambiguous ? section ?? undefined : undefined });
        } catch (cause) {
          photos.push({ name: file.name, target: null, error: cause instanceof Error ? cause.message : String(cause) });
        }
      }
      if (!job.signal.aborted) setReview({ source, sections, photos });
    } catch (cause) {
      if (!job.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (work.current === job && !job.signal.aborted) setProgress('');
    }
  }

  function insert() {
    if (!review || editor.isDestroyed) return;
    if (!editor.state.doc.eq(review.source)) {
      setError('The document changed. Choose the photos again to refresh their placements.');
      return;
    }
    const images = review.photos.flatMap(({ src, name, target }) =>
      src && target !== null ? [{ src, section: target, alt: name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }] : []);
    if (!images.length) return;
    editor.view.dispatch(insertAlignedPhotos(editor.state, review.sections, images));
    onInserted(images.length);
  }

  return (
    <section aria-label="Align photos" className="no-print shrink-0 max-h-[48vh] overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 text-sm text-slate-800">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold"><Images size={16} /> Align photos</h2>
        <button type="button" className="rounded p-1 hover:bg-slate-100" aria-label="Close photo alignment" onClick={onClose}><X size={16} /></button>
      </div>
      {!review && !progress && <p className="my-2 text-sm text-slate-600">Choose photos to match to sections of this document. Matching runs on this Mac.</p>}
      {progress && <p className="my-2 text-sm" role="status">{progress}</p>}
      {(error || stale) && <p className="my-2 text-sm text-amber-800" role="alert">
        {error || 'The document changed. Choose the photos again to refresh their placements.'}
      </p>}
      {review && (
        <ul className="my-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {review.photos.map((photo, index) => (
            <li key={index} className="flex min-w-0 gap-3 rounded-md border border-slate-200 p-2">
              {photo.src && <img className="h-16 w-20 shrink-0 rounded object-cover" alt="" src={photo.src} />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium" title={photo.name}>{photo.name}</p>
                {photo.error ? <p className="mt-1 text-xs text-amber-800">{photo.error}</p> : (
                  <select aria-label={`Place ${photo.name}`} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs" disabled={stale} value={photo.target ?? ''}
                    onChange={event => {
                      const target = event.target.value === '' ? null : Number(event.target.value);
                      setReview(current => current && ({ ...current, photos: current.photos.map((item, i) => i === index ? { ...item, target } : item) }));
                    }}>
                    <option value="">Leave out</option>
                    {review.sections.map((section, i) => <option key={i} value={i}>{section.label}</option>)}
                  </select>
                )}
                {photo.target === null && photo.suggestion !== undefined && <p className="mt-1 truncate text-xs text-amber-800">
                  Check match · {review.sections[photo.suggestion].label}
                </p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2">
        <input ref={fileInput} type="file" multiple accept="image/*,.heic,.heif,.tif,.tiff" hidden aria-label="Travel photos"
          onChange={event => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = '';
            if (files.length) void analyze(files);
          }} />
        <button type="button" className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:opacity-40"
          disabled={Boolean(progress)} onClick={() => fileInput.current?.click()}>
          {review ? 'Choose other photos…' : 'Choose photos…'}
        </button>
        {review && <button type="button" disabled={stale || !selected} onClick={insert}
          className="rounded-md bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-40">
          Insert {selected} {selected === 1 ? 'photo' : 'photos'}
        </button>}
      </div>
    </section>
  );
}
