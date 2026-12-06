import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DocsApp } from '../components/docs/DocsApp';
import { SlidesApp } from '../components/slides/SlidesApp';
import { createPresentationFromTemplate } from '../engine/slides/slideTemplates';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function paste(target: EventTarget) {
  const file = new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ac8AAAAASUVORK5CYII='), c => c.charCodeAt(0))],
    'Forma Photo.png', { type: 'image/png' });
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files: [file], getData: () => '' } });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
}

it('pastes the PNG clipboard representation into an editable document', async () => {
  await act(async () => root.render(<DocsApp document={{
    id: 'photo-paste', title: 'Photo paste', html: '<p></p>', pageSettings: { pageSize: 'letter', margins: 'normal', fontFamily: 'Inter' },
    createdAt: 1, updatedAt: 1,
  }} editorStates={new Map()} onChangeDocument={vi.fn()} onPendingChange={vi.fn()}
    onImportNewDocument={vi.fn()} onClearPendingInsert={vi.fn()} onNotify={vi.fn()} />));
  await act(async () => {
    paste(host.querySelector('.forma-doc-editor')!);
    await vi.waitFor(() => expect(host.querySelector('.forma-doc-editor img')?.getAttribute('src')).toMatch(/^data:image\/png;base64,/));
  });
});

it('pastes the PNG as an image on the current slide', async () => {
  const changed = vi.fn();
  await act(async () => root.render(<SlidesApp deck={createPresentationFromTemplate('pitch')}
    onChangeDeck={changed} onNotify={vi.fn()} onImportDeckFile={vi.fn()} />));
  await act(async () => {
    paste(window);
    await vi.waitFor(() => expect(changed).toHaveBeenCalled());
  });
  expect(changed.mock.lastCall![0].slides[0].elements.at(-1)).toMatchObject({
    kind: 'image', src: expect.stringMatching(/^data:image\/png;base64,/),
  });
});
