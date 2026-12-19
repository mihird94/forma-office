import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import App from '../App';
import { createBlankNotebook } from '../engine/notebook/notebookTemplates';
import { exportNotebookToIpynb } from '../engine/notebook/ipynbCodec';
import { NOTEBOOKS_KEY, readWorkspaceFile } from '../storage/notebookStore';

const path = '/tmp/Original.ipynb';
vi.mock('../storage/recordStore', () => ({
  initializeWorkspace: async () => {},
  useStoredRecords(key: string) {
    const [items, setItems] = useState(() => key === NOTEBOOKS_KEY
      ? [{ ...createBlankNotebook('Original'), nativePath: path, id: 'nb' }] : []);
    return { items, setItems, state: () => 'saved' };
  },
}));
vi.mock('../storage/notebookStore', async load => ({
  ...(await load<typeof import('../storage/notebookStore')>()),
  readWorkspaceFile: vi.fn(),
}));
vi.mock('../components/notebook/NotebookApp', () => ({
  NotebookApp: ({ notebook }: { notebook: ReturnType<typeof createBlankNotebook> }) =>
    <article>{notebook.cells[0].source}</article>,
}));

it('renames in place and only clears a disk alert after a successful reload', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('confirm', () => true);
  const postMessage = vi.fn();
  vi.stubGlobal('webkit', { messageHandlers: { formaWatchFile: { postMessage } } });
  history.replaceState(null, '', '?app=lab&file=nb');
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<App />));
    expect(postMessage).toHaveBeenCalledWith({ paths: [path] });
    const tab = host.querySelector('.forma-file-tab')!;
    await act(async () => { tab.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
    const input = tab.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Renamed');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
    expect(document.title).toBe('Renamed — Forma Lab');
    expect(host.querySelector('article')?.textContent).toContain('# Renamed');
    const bridge = window as unknown as { __formaExternalFileChanged(path: string): void };
    await act(async () => bridge.__formaExternalFileChanged(path));
    const reload = () => Array.from(host.querySelectorAll('button')).find(b => b.textContent === 'Reload from Disk');
    vi.mocked(readWorkspaceFile).mockResolvedValueOnce(null);
    await act(async () => reload()!.click());
    expect(reload()).toBeTruthy();
    vi.mocked(readWorkspaceFile).mockResolvedValueOnce({
      path, name: 'Original.ipynb', content: exportNotebookToIpynb(createBlankNotebook('From disk')),
    });
    await act(async () => reload()!.click());
    expect(host.querySelector('article')?.textContent).toContain('# From disk');
    expect(reload()).toBeUndefined();
    expect(host.querySelectorAll('.forma-file-tab')).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
  }
});
