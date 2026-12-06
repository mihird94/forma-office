const rasterNotice = 'This layer must contain an image. Please convert it to raster to apply this tool.';

export function installLayerControls() {
  const hint = document.getElementById('photo-layer-help');
  const selectImage = document.getElementById('photo-select-image');
  const rasterize = document.getElementById('photo-rasterize');
  const { Layers, AppConfig } = window;
  const panel = Layers.Base_gui.GUI_layers;
  let photo;

  function update() {
    const active = AppConfig.layer;
    const needsRaster = active?.type != null && (active.type !== 'image' || active.is_vector);
    hint.hidden = !needsRaster;
    if (!needsRaster) return;
    const images = Layers.get_sorted_layers().filter(layer => layer.type === 'image' && !layer.is_vector && layer.visible);
    photo = images.find(layer => layer.order < active.order) ?? images[0];
    selectImage.hidden = !photo;
    selectImage.title = photo ? `Select ${photo.name}` : '';
    rasterize.title = `Convert ${active.name} to pixels. You can undo this change.`;
  }

  const renderLayers = panel.render_layers.bind(panel);
  panel.render_layers = () => {
    renderLayers();
    update();
  };
  update();
  selectImage.onclick = () => { if (photo) void Layers.select(photo.id); };
  rasterize.onclick = () => document.getElementById('layer_raster').click();

  // miniPaint uses a single toast for raster-only commands. Point it to the
  // same controls the user can use from the Layers panel.
  const notices = new MutationObserver(records => {
    if (hint.hidden) return;
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (node instanceof HTMLElement && node.matches('.ajs-message.ajs-error') &&
          node.textContent === rasterNotice) {
          node.textContent = photo
            ? `This tool edits pixels. In Layers, use Select Photo to edit “${photo.name}”, or Rasterize Layer to edit the current layer.`
            : 'This tool edits pixels. Use Rasterize Layer in Layers to edit the current layer.';
        }
      }
    }
  });
  notices.observe(document.body, { childList: true, subtree: true });
}
