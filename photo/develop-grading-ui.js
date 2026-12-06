import { colorRanges, createCurveTable, curveChannels, gradeZones, normalizeGrade, parseCube } from './develop-grade.js';
import { bounded, button, field, filePicker, section, select, stagePoint, titleCase, toggle, toolbar } from './develop-widgets.js';

const curveColors = { master: '#e1e9f6', red: '#ee8791', green: '#8ad7a2', blue: '#89aaff' };
const normalGrade = normalizeGrade();

export function installGradingControls(container, access) {
  const group = section(container, 'Color grading');
  const fields = [];
  const enable = toggle(group, 'Enable color grading', value => edit(grade => { grade.enabled = value; }));
  const recipe = () => access.recipe().grade ?? normalGrade;
  const edit = (change, commit = true) => access.edit(next => {
    next.grade = normalizeGrade(next.grade);
    change(next.grade);
  }, commit);

  const curves = section(group, 'Tone curves');
  for (const element of [group, curves]) element.addEventListener('toggle', access.refresh);
  let channel = 'master', point = 0, drag = false;
  const channels = select(curves, 'Curve channel', curveChannels.map(key => [key, titleCase(key)]), value => {
    channel = value;
    point = 0;
    access.refresh();
  });
  const plot = document.createElement('canvas');
  plot.className = 'develop-curve';
  plot.width = plot.height = 256;
  plot.setAttribute('aria-label', 'Tone curve. Click to add a point or drag a point.');
  curves.append(plot);
  const curveTools = toolbar(curves);
  const points = select(curveTools, 'Curve control point', [], value => { point = Number(value); access.refresh(); });
  const deletePoint = button(curveTools, 'Remove point', () => edit(grade => {
    grade.curves[channel].splice(point, 1);
    point = Math.max(0, point - 1);
  }));
  const resetCurve = button(curveTools, 'Reset curve', () => edit(grade => { grade.curves[channel] = [[0, 0], [1, 1]]; point = 0; }));
  function moveCurve(x, y, commit) {
    edit(grade => {
      const entries = grade.curves[channel];
      const last = entries.length - 1;
      entries[point] = [point === 0 ? 0 : point === last ? 1 :
        bounded(x, entries[point - 1][0] + 0.002, entries[point + 1][0] - 0.002), y];
    }, commit);
  }
  const xField = field(curves, 'Curve input', { min: 0, max: 100, step: 0.1 }, (x, commit) =>
    moveCurve(x / 100, recipe().curves[channel][point][1], commit));
  const yField = field(curves, 'Curve output', { min: 0, max: 100, step: 0.1 }, (y, commit) =>
    moveCurve(recipe().curves[channel][point][0], y / 100, commit));

  plot.onpointerdown = event => {
    if (!access.available() || !recipe().enabled) return;
    const [x, down] = stagePoint(event, plot);
    const y = 1 - down;
    const entries = recipe().curves[channel];
    let closest = entries.findIndex(([px, py]) => Math.hypot(px - x, py - y) < 0.055);
    if (closest === -1) {
      closest = entries.findIndex(([px]) => Math.abs(px - x) < 0.002);
      if (closest !== -1) {
        point = closest;
      } else {
        if (entries.length >= 24) return;
        point = entries.findIndex(([px]) => px > x);
        edit(grade => { grade.curves[channel].splice(point, 0, [x, y]); }, false);
      }
    } else point = closest;
    drag = true;
    plot.setPointerCapture(event.pointerId);
    moveCurve(x, y, false);
  };
  plot.onpointermove = event => {
    if (drag) {
      const [x, y] = stagePoint(event, plot);
      moveCurve(x, 1 - y, false);
    }
  };
  plot.onpointerup = event => {
    if (!drag) return;
    drag = false;
    const [x, y] = stagePoint(event, plot);
    moveCurve(x, 1 - y, true);
  };
  plot.onpointercancel = () => { drag = false; access.cancel(); };

  const mixer = section(group, 'HSL mixer');
  let range = 0;
  const tone = select(mixer, 'Color range', colorRanges.map((value, index) => [index, value]), value => {
    range = Number(value);
    access.refresh();
  });
  for (const [key, name, min, max] of [['hue', 'Hue shift', -180, 180], ['saturation', 'Range saturation', -100, 100], ['lightness', 'Range lightness', -100, 100]]) {
    const widget = field(mixer, name, { min, max }, (value, commit) =>
      edit(grade => { grade.mixer[range][key] = value; }, commit));
    fields.push((grade, disabled) => widget.sync(grade.mixer[range][key], disabled));
  }

  const wheels = section(group, 'Color wheels');
  let zone = 'midtones';
  const wheelZones = select(wheels, 'Tonal zone', gradeZones.map(key => [key, titleCase(key)]), value => { zone = value; access.refresh(); });
  const wheel = document.createElement('div');
  wheel.className = 'develop-wheel';
  wheel.setAttribute('aria-hidden', 'true');
  const marker = document.createElement('i');
  wheel.append(marker);
  wheels.append(wheel);
  let wheelDrag = false;
  function moveWheel(event, commit) {
    const [x, y] = stagePoint(event, wheel);
    edit(grade => {
      grade.wheels[zone].hue = Math.round((Math.atan2(y - 0.5, x - 0.5) * 180 / Math.PI + 360) % 360) % 360;
      grade.wheels[zone].amount = Math.round(bounded(Math.hypot(x - 0.5, y - 0.5) * 2) * 100);
    }, commit);
  }
  wheel.onpointerdown = event => {
    if (!access.available() || !recipe().enabled) return;
    wheelDrag = true;
    wheel.setPointerCapture(event.pointerId);
    moveWheel(event, false);
  };
  wheel.onpointermove = event => { if (wheelDrag) moveWheel(event, false); };
  wheel.onpointerup = event => { if (wheelDrag) { wheelDrag = false; moveWheel(event, true); } };
  wheel.onpointercancel = () => { wheelDrag = false; access.cancel(); };
  for (const [key, name, max] of [['hue', 'Wheel hue', 359], ['amount', 'Wheel intensity', 100]]) {
    const widget = field(wheels, name, { min: 0, max }, (value, commit) =>
      edit(grade => { grade.wheels[zone][key] = value; }, commit));
    fields.push((grade, disabled) => widget.sync(grade.wheels[zone][key], disabled));
  }

  const mono = section(group, 'Black and white');
  const blackWhite = toggle(mono, 'Convert to monochrome', value => edit(grade => {
    grade.monochrome = value;
    grade.monochromeAmount = 1;
  }));
  for (const [i, name] of colorRanges.entries()) {
    const channel = field(mono, name + ' luminance', { min: -100, max: 100 }, (value, commit) =>
      edit(grade => { grade.blackWhite[i] = value; }, commit));
    fields.push((grade, disabled) => channel.sync(grade.blackWhite[i], disabled || !grade.monochrome));
  }

  const extension = section(group, 'LUT and film');
  const file = filePicker(extension, '.cube', async ([source]) => {
    try {
      if (source.size > 14_000_000) throw new Error('This LUT exceeds the supported file size.');
      const lut = parseCube(await source.text(), source.name);
      edit(grade => { grade.lut = lut; });
    } catch (error) { access.status(error.message); }
  });
  const lutBtns = toolbar(extension);
  const lutLoad = button(lutBtns, 'Import .cube', () => file.click());
  const lutRemove = button(lutBtns, 'Remove LUT', () => edit(grade => { grade.lut = null; }));
  const lutName = document.createElement('output');
  extension.append(lutName);
  const lutAmount = field(extension, 'LUT intensity', { min: 0, max: 100 }, (value, commit) =>
    edit(grade => { grade.lutAmount = value; }, commit));
  fields.push((grade, disabled) => lutAmount.sync(grade.lutAmount, disabled || !grade.lut));
  for (const [key, name, min, max] of [
    ['vignette', 'Vignette', -100, 100], ['midpoint', 'Vignette midpoint', 10, 90],
    ['feather', 'Vignette feather', 5, 100], ['grain', 'Film grain', 0, 100], ['grainSize', 'Grain size', 1, 12],
  ]) {
    const widget = field(extension, name, { min, max }, (value, commit) =>
      edit(grade => { grade.film[key] = value; }, commit));
    fields.push((grade, disabled) => widget.sync(grade.film[key], disabled));
  }

  function paintCurve(grade) {
    const ctx = plot.getContext('2d');
    const size = plot.width;
    const entries = grade.curves[channel];
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = '#3e4655';
    for (let i = 1; i < 4; i++) {
      const p = i * size / 4;
      ctx.beginPath();
      ctx.moveTo(p, 0); ctx.lineTo(p, size);
      ctx.moveTo(0, p); ctx.lineTo(size, p);
      ctx.stroke();
    }
    ctx.strokeStyle = curveColors[channel];
    ctx.beginPath();
    for (const [x, value] of createCurveTable(entries).entries()) ctx.lineTo(x, size - 1 - value);
    ctx.stroke();
    entries.forEach(([x, y], index) => {
      ctx.beginPath();
      ctx.fillStyle = index === point ? '#fff' : curveColors[channel];
      ctx.arc(4 + x * (size - 8), 4 + (1 - y) * (size - 8), index === point ? 4.5 : 3, 0, 2 * Math.PI);
      ctx.fill();
    });
  }

  return function sync(next, available) {
    const grade = next.grade ?? normalGrade;
    const disabled = !available || !grade.enabled;
    enable.disabled = !available;
    enable.checked = grade.enabled;
    channels.disabled = tone.disabled = wheelZones.disabled = disabled;
    blackWhite.disabled = disabled;
    blackWhite.checked = grade.monochrome;
    for (const update of fields) update(grade, disabled);
    const entries = grade.curves[channel];
    point = Math.min(point, entries.length - 1);
    const options = entries.map(([x, y], index) => [index, `Point ${index + 1} · ${Math.round(x * 100)} → ${Math.round(y * 100)}`]);
    points.replaceChildren(...options.map(([id, label]) => new Option(label, id)));
    points.value = point;
    points.disabled = disabled;
    deletePoint.disabled = disabled || point === 0 || point === entries.length - 1;
    resetCurve.disabled = disabled;
    xField.sync(entries[point][0] * 100, deletePoint.disabled);
    yField.sync(entries[point][1] * 100, disabled);
    if (group.open && curves.open) paintCurve(grade);
    const hue = grade.wheels[zone].hue * Math.PI / 180;
    const radius = grade.wheels[zone].amount / 2;
    marker.style.left = `${50 + Math.cos(hue) * radius}%`;
    marker.style.top = `${50 + Math.sin(hue) * radius}%`;
    lutLoad.disabled = disabled;
    lutRemove.disabled = disabled || !grade.lut;
    lutName.textContent = grade.lut?.name ?? '';
  };
}
