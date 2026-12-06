import { prepareDevelopMasks } from './develop-masks.js';
import { normalizeRecipe } from './develop-recipe.js';

const supportedExts = /\.(jpe?g|png|webp|gif|bmp|tiff?|hei[cf]|psd|fphoto|json|dng|cr[23]|nef|nrw|arw|raf|rw2|orf|pef|srw|iiq|3fr|dcr|erf|mos|mrw|raw|rwl|sr2|x3f)$/i;

export function installFilmstrip({ bridge, openFile, openBytes, getActiveLayer, applyRecipeToActiveLayer, decodeReference, saveFile, status }) {
  const container = document.getElementById('photo-filmstrip');
  const titleEl = document.getElementById('filmstrip-folder-name');
  const statsEl = document.getElementById('filmstrip-stats');
  const listEl = document.getElementById('filmstrip-list');
  const browserInput = document.getElementById('photo-folder-input');

  let folderName = '';
  let items = []; // [{ name, size, file?, thumbUrl? }]
  let flags = {}; // name -> 'keep' | 'reject'
  let recipes = {}; // name -> Develop recipe object
  let activeName = '';
  let filter = 'all'; // 'all' | 'keep' | 'unflagged' | 'reject'
  let saveTimer;
  let objectUrls = [];

  const cleanupUrls = () => {
    for (const url of objectUrls) URL.revokeObjectURL(url);
    objectUrls = [];
  };

  function persistActiveRecipe() {
    if (!activeName || !folderName) return;
    const active = getActiveLayer();
    if (active?._formaDevelop) {
      recipes[activeName] = normalizeRecipe(active._formaDevelop);
    }
  }

  function scheduleSaveSidecar() {
    if (!bridge || !folderName) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      void bridge.postMessage({
        action: 'folder-save-cull',
        data: JSON.stringify({ version: 1, flags, recipes }),
      }).catch(() => {});
    }, 180);
  }

  function filteredItems() {
    return items.filter(item => {
      const flag = flags[item.name];
      if (filter === 'keep') return flag === 'keep';
      if (filter === 'reject') return flag === 'reject';
      if (filter === 'unflagged') return !flag;
      return true;
    });
  }

  function updateSummary() {
    const kept = items.filter(i => flags[i.name] === 'keep').length;
    const rejected = items.filter(i => flags[i.name] === 'reject').length;
    titleEl.textContent = folderName || 'Folder';
    statsEl.textContent = `${items.length} photos · ${kept} kept · ${rejected} rejected`;
    for (const btn of container.querySelectorAll('[data-cull-filter]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.cullFilter === filter));
    }
  }

  const observer = typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const card = entry.target;
          observer.unobserve(card);
          const name = card.dataset.name;
          const item = items.find(i => i.name === name);
          const img = card.querySelector('img');
          if (!item || !img || img.dataset.loaded) continue;
          img.dataset.loaded = '1';
          if (item.file && /\.(jpe?g|png|webp|gif|bmp)$/i.test(item.name)) {
            const url = URL.createObjectURL(item.file);
            objectUrls.push(url);
            img.src = url;
          } else if (bridge) {
            void bridge.postMessage({ action: 'folder-thumb', name }).then(b64 => {
              if (b64) img.src = `data:image/jpeg;base64,${b64}`;
            }).catch(() => {});
          }
        }
      }, { root: listEl, rootMargin: '180px' })
    : null;

  function renderList() {
    updateSummary();
    observer?.disconnect();
    const visible = filteredItems();
    const nodes = visible.map(item => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'filmstrip-card';
      card.dataset.name = item.name;
      if (item.name === activeName) card.classList.add('active');
      const flag = flags[item.name];
      if (flag) card.dataset.flag = flag;

      const thumb = document.createElement('img');
      thumb.alt = item.name;
      if (item.thumbUrl) {
        thumb.src = item.thumbUrl;
        thumb.dataset.loaded = '1';
      }
      const badge = document.createElement('span');
      badge.className = 'filmstrip-flag';
      badge.textContent = flag === 'keep' ? 'Keep' : flag === 'reject' ? 'Reject' : '';

      const label = document.createElement('span');
      label.className = 'filmstrip-name';
      label.textContent = item.name;

      card.append(thumb, badge, label);
      card.onclick = () => void openItem(item.name);
      return card;
    });
    listEl.replaceChildren(...nodes);
    for (const card of nodes) {
      if (observer) observer.observe(card);
      else if (bridge) {
        const name = card.dataset.name;
        const img = card.querySelector('img');
        void bridge.postMessage({ action: 'folder-thumb', name }).then(b64 => {
          if (b64) img.src = `data:image/jpeg;base64,${b64}`;
        }).catch(() => {});
      }
    }
    const activeCard = listEl.querySelector('.filmstrip-card.active');
    activeCard?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  }

  async function openItem(name) {
    const target = items.find(i => i.name === name);
    if (!target) return;
    persistActiveRecipe();
    scheduleSaveSidecar();
    activeName = name;
    renderList();
    try {
      if (target.file) {
        await openFile(target.file);
      } else if (bridge) {
        status(`Loading ${name}…`);
        const json = await bridge.postMessage({ action: 'folder-read', name });
        const payload = JSON.parse(json);
        await openBytes(payload.name, payload.mime, payload.data);
      }
      if (recipes[name]) {
        const recipe = normalizeRecipe(recipes[name]);
        await prepareDevelopMasks(recipe);
        await applyRecipeToActiveLayer(recipe);
      }
    } catch (error) {
      status(error?.message || String(error));
    }
  }

  function step(delta) {
    const visible = filteredItems();
    if (!visible.length) return;
    const idx = visible.findIndex(i => i.name === activeName);
    const nextIdx = idx < 0 ? 0 : Math.max(0, Math.min(visible.length - 1, idx + delta));
    if (visible[nextIdx]) void openItem(visible[nextIdx].name);
  }

  function setFlag(flag) {
    if (!activeName) return;
    if (flag) flags[activeName] = flag;
    else delete flags[activeName];
    persistActiveRecipe();
    scheduleSaveSidecar();
    renderList();
  }

  async function pickFolder() {
    try {
      if (!bridge) {
        browserInput?.click();
        return;
      }
      const raw = await bridge.postMessage({ action: 'folder-pick' });
      if (!raw) return;
      const data = JSON.parse(raw);
      cleanupUrls();
      folderName = data.folderName || 'Folder';
      items = data.items || [];
      flags = typeof data.cull?.flags === 'object' && data.cull.flags ? data.cull.flags : {};
      recipes = typeof data.cull?.recipes === 'object' && data.cull.recipes ? data.cull.recipes : {};
      filter = 'all';
      container.hidden = false;
      document.body.classList.add('has-filmstrip');
      document.getElementById('photo-develop')?.click();
      if (items.length) {
        await openItem(items[0].name);
      } else {
        activeName = '';
        renderList();
        status('No supported photos found in that folder.');
      }
    } catch (error) {
      status(error?.message || String(error));
    }
  }

  browserInput?.addEventListener('change', async () => {
    const list = Array.from(browserInput.files ?? [])
      .filter(f => !f.name.startsWith('.') && supportedExts.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    browserInput.value = '';
    if (!list.length) {
      status('No supported photos found in the selected folder.');
      return;
    }
    cleanupUrls();
    const firstPath = list[0].webkitRelativePath || '';
    folderName = firstPath.split('/')[0] || 'Folder';
    items = list.slice(0, 400).map(file => ({ name: file.name, size: file.size, file }));
    flags = {};
    recipes = {};
    filter = 'all';
    container.hidden = false;
    document.body.classList.add('has-filmstrip');
    document.getElementById('photo-develop')?.click();
    await openItem(items[0].name);
  });

  for (const btn of container.querySelectorAll('[data-cull-filter]')) {
    btn.onclick = () => {
      filter = btn.dataset.cullFilter;
      renderList();
    };
  }
  document.getElementById('filmstrip-prev').onclick = () => step(-1);
  document.getElementById('filmstrip-next').onclick = () => step(1);
  document.getElementById('filmstrip-keep').onclick = () => setFlag('keep');
  document.getElementById('filmstrip-reject').onclick = () => setFlag('reject');
  document.getElementById('filmstrip-clear-flag').onclick = () => setFlag(null);
  document.getElementById('filmstrip-close').onclick = () => {
    persistActiveRecipe();
    scheduleSaveSidecar();
    container.hidden = true;
    document.body.classList.remove('has-filmstrip');
  };
  document.getElementById('filmstrip-sync-kept').onclick = () => {
    const active = getActiveLayer();
    const currentRecipe = normalizeRecipe(active?._formaDevelop);
    const kept = items.filter(i => flags[i.name] === 'keep');
    if (!kept.length) {
      status('Flag at least one photo as Keep (P) before syncing.');
      return;
    }
    for (const item of kept) recipes[item.name] = currentRecipe;
    scheduleSaveSidecar();
    status(`Synced Develop recipe to ${kept.length} kept ${kept.length === 1 ? 'photo' : 'photos'}.`);
  };
  document.getElementById('filmstrip-export-kept').onclick = async () => {
    persistActiveRecipe();
    const kept = items.filter(i => flags[i.name] === 'keep');
    if (!kept.length) {
      status('Flag at least one photo as Keep (P) before exporting.');
      return;
    }
    try {
      const files = [];
      for (const item of kept) {
        if (item.file) {
          files.push(item.file);
        } else if (bridge) {
          status(`Preparing ${item.name}…`);
          const payload = JSON.parse(await bridge.postMessage({ action: 'folder-read', name: item.name }));
          const bytes = Uint8Array.from(atob(payload.data), c => c.charCodeAt(0));
          files.push(new File([bytes], payload.name, { type: payload.mime }));
        }
      }
      for (const item of kept) {
        if (recipes[item.name]) await prepareDevelopMasks(recipes[item.name]);
      }
      const { renderBatch } = await import('./develop-batch.js');
      const { blob, count, skipped } = await renderBatch(
        files,
        file => normalizeRecipe(recipes[file.name]),
        decodeReference,
        status
      );
      if (await saveFile(blob, `${(folderName || 'kept-photos').replace(/[\\/:]/g, '_')}-kept.zip`)) {
        status(`Exported ${count} kept ${count === 1 ? 'photo' : 'photos'}${skipped ? ` · ${skipped} skipped` : ''}.`);
      }
    } catch (error) {
      status(error?.message || String(error));
    }
  };

  window.addEventListener('keydown', event => {
    if (container.hidden) return;
    if (document.body.dataset.photoWorkspace !== 'develop') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target?.tagName)) return;
    const key = event.key.toLowerCase();
    if (event.key === 'ArrowLeft') { event.preventDefault(); step(-1); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); step(1); }
    else if (key === 'p') { event.preventDefault(); setFlag('keep'); }
    else if (key === 'x') { event.preventDefault(); setFlag('reject'); }
    else if (key === 'u') { event.preventDefault(); setFlag(null); }
  }, true);

  return { pickFolder, isOpen: () => !container.hidden };
}
