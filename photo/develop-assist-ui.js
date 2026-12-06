import { adaptPhoto, analyzePhoto, matchPhoto } from './develop-analysis.js';
import { copyImage } from './develop-render.js';
import { button, filePicker, section, toolbar } from './develop-widgets.js';

function analyze(canvas) {
  const region = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return analyzePhoto(region.data, region.width);
}

export function installAssistControls(container, access) {
  const group = section(container, 'Local adjustments');
  const tools = toolbar(group);
  const diagnostic = document.createElement('output');
  diagnostic.className = 'develop-diagnostics';
  group.append(diagnostic);
  const palette = document.createElement('div');
  palette.className = 'develop-palette';
  palette.setAttribute('aria-label', 'Reference palette');
  group.append(palette);
  const actions = [];
  for (const [key, label] of [['exposure', 'Auto exposure'], ['contrast', 'Auto contrast'],
    ['tone', 'Auto tone'], ['enhance', 'Auto enhance']]) {
    actions.push(button(tools, label, () => {
      const data = analyze(access.original());
      if (!data.count) return access.status('Open a visible photo for automatic adjustments.');
      access.replace(adaptPhoto(access.committed(), data, key), true);
      access.status(`${label} applied as editable settings.`);
    }));
  }
  actions.push(button(tools, 'Inspect photo', () => {
    const data = analyze(access.original());
    if (!data.count) { diagnostic.textContent = 'There are no opaque pixels to analyze.'; return; }
    const range = [data.percentile(0.05), data.percentile(0.95)].join('–');
    diagnostic.textContent = `Tonal range ${range} of 255 · ${(data.clippedShadows * 100).toFixed(1)}% clipped shadows · ${(data.clippedHighlights * 100).toFixed(1)}% clipped highlights. Edge detail ${data.sharpness.toFixed(1)}${data.sharpness < 2.1 ? ' (low, check focus)' : ''}. Noise estimate ${data.noise.toFixed(1)}.`;
  }));
  const demoTools = toolbar(group);
  actions.push(button(demoTools, 'Compare auto tone', () => {
    const data = analyze(access.original());
    if (!data.count) return access.status('Open a visible photo for the tone comparison.');
    access.replace(adaptPhoto(access.committed(), data, 'tone'), false);
    access.compare('split');
    diagnostic.textContent = 'Drag the split slider to compare the original with auto tone. Auto tone balances the dark and bright areas using the photo’s histogram.';
  }));
  actions.push(button(demoTools, 'End comparison', () => {
    access.cancel();
    access.compare('after');
    diagnostic.textContent = '';
  }));

  const reference = filePicker(group, access.sourceFileTypes, async ([file]) => {
    const target = access.layerKey();
    try {
      const image = await access.decodeReference(file);
      if (!access.available() || target !== access.layerKey()) return;
      const sample = document.createElement('canvas');
      copyImage(sample, image, 700);
      const source = analyze(access.original()), comparison = analyze(sample);
      if (!source.count || !comparison.count) throw new Error('The photo and reference need visible pixels.');
      palette.replaceChildren(...comparison.colors.map(color => {
        const swatch = document.createElement('span');
        swatch.style.backgroundColor = `rgb(${color.join(',')})`;
        swatch.title = '#' + color.map(value => value.toString(16).padStart(2, '0')).join('');
        return swatch;
      }));
      access.replace(matchPhoto(access.committed(), source, comparison), true);
      access.status(`Matched tone and color to ${file.name}.`);
    } catch (error) { access.status(error.message); }
  });
  actions.push(button(toolbar(group), 'Match reference photo…', () => reference.click()));
  return (_, available) => { for (const action of actions) action.disabled = !available; };
}
