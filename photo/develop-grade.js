const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const valueIn = (value, min, max, fallback = 0) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
export const colorRanges = ['Red', 'Orange', 'Yellow', 'Green', 'Aqua', 'Blue', 'Purple', 'Magenta'];
const rangeCenters = [0, 30, 60, 120, 180, 240, 275, 320];
export const curveChannels = ['master', 'red', 'green', 'blue'];
export const gradeZones = ['shadows', 'midtones', 'highlights'];
const linear = [[0, 0], [1, 1]];
const validatedLuts = new WeakSet();

function normalizeCurve(points) {
  if (!Array.isArray(points)) return linear.map(point => [...point]);
  const ordered = points.slice(0, 24).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .map(([x, y]) => [clamp(x), clamp(y)]).sort((a, b) => a[0] - b[0]);
  const unique = ordered.filter((point, index) => index === 0 || point[0] - ordered[index - 1][0] >= 0.001);
  if (unique[0]?.[0] !== 0) unique.unshift([0, 0]);
  if (unique.at(-1)?.[0] !== 1) unique.push([1, 1]);
  return unique;
}

function normalizeLut(input) {
  if (!input || typeof input !== 'object') return null;
  if (validatedLuts.has(input)) return input;
  const { dimensions, size, values } = input;
  if ((dimensions !== 1 && dimensions !== 3) || !Number.isSafeInteger(size)
      || size < 2 || size > (dimensions === 3 ? 65 : 4096)
      || !Array.isArray(values) || values.length !== (size ** dimensions) * 3
      || values.some(value => !Number.isFinite(value) || Math.abs(value) > 64)) return null;
  const min = [0, 1, 2].map(i => valueIn(input.min?.[i], -64, 64));
  const max = [0, 1, 2].map(i => valueIn(input.max?.[i], -64, 64, 1));
  if (max.some((value, i) => value - min[i] < 1e-6)) return null;
  const lut = Object.freeze({
    dimensions, size, values: Object.freeze([...values]), min: Object.freeze(min), max: Object.freeze(max),
    name: typeof input.name === 'string' ? input.name.slice(0, 120) : 'Imported LUT',
  });
  validatedLuts.add(lut);
  return lut;
}

export function parseCube(text, name) {
  if (text.length > 14_000_000) throw new Error('This LUT exceeds the supported file size.');
  const candidate = { name, values: [] };
  for (const row of text.split(/\r?\n/)) {
    const line = row.split('#')[0].trim();
    if (!line || /^TITLE\s/i.test(line)) continue;
    const [field, ...values] = line.split(/\s+/);
    if (/^LUT_[13]D_SIZE$/i.test(field)) {
      if (candidate.dimensions) throw new Error('Use a single one-dimensional or three-dimensional .cube LUT.');
      candidate.dimensions = Number(field[4]);
      candidate.size = Number(values[0]);
      continue;
    }
    if (/^DOMAIN_(MIN|MAX)$/i.test(field)) {
      if (values.length !== 3 || values.some(value => !Number.isFinite(Number(value)))) throw new Error('Invalid LUT domain.');
      candidate[field.slice(7).toLowerCase()] = values.map(Number);
      continue;
    }
    if (values.length !== 2 || [field, ...values].some(value => !Number.isFinite(Number(value)))) {
      throw new Error('Invalid .cube LUT row.');
    }
    candidate.values.push(Number(field), ...values.map(Number));
  }
  const lut = normalizeLut(candidate);
  if (!lut) throw new Error('Invalid or unsupported .cube LUT.');
  return lut;
}

export function normalizeGrade(input) {
  const grade = {
    enabled: input?.enabled !== false,
    curves: Object.fromEntries(curveChannels.map(channel => [channel, normalizeCurve(input?.curves?.[channel])])),
    mixer: colorRanges.map((_, i) => {
      const source = input?.mixer?.[i];
      return { hue: valueIn(source?.hue, -180, 180), saturation: valueIn(source?.saturation, -100, 100), lightness: valueIn(source?.lightness, -100, 100) };
    }),
    wheels: Object.fromEntries(gradeZones.map(zone => [zone, {
      hue: valueIn(input?.wheels?.[zone]?.hue, 0, 359),
      amount: valueIn(input?.wheels?.[zone]?.amount, 0, 100),
    }])),
    monochrome: input?.monochrome === true,
    monochromeAmount: valueIn(input?.monochromeAmount, 0, 1, 1),
    blackWhite: colorRanges.map((_, i) => valueIn(input?.blackWhite?.[i], -100, 100)),
    lut: normalizeLut(input?.lut),
    lutAmount: valueIn(input?.lutAmount, 0, 100, 100),
    film: {
      vignette: valueIn(input?.film?.vignette, -100, 100),
      midpoint: valueIn(input?.film?.midpoint, 10, 90, 50),
      feather: valueIn(input?.film?.feather, 5, 100, 65),
      grain: valueIn(input?.film?.grain, 0, 100),
      grainSize: valueIn(input?.film?.grainSize, 1, 12, 2),
    },
  };
  return grade;
}

export function gradeIsActive(grade, includeBypassed = false) {
  return !!grade && (includeBypassed || grade.enabled) && (
    curveChannels.some(channel => grade.curves[channel].some(([x, y]) => x !== y)) ||
    grade.mixer.some(values => values.hue || values.saturation || values.lightness) ||
    gradeZones.some(zone => grade.wheels[zone].amount) || (grade.monochrome && grade.monochromeAmount) ||
    (grade.lut && grade.lutAmount) || grade.film.vignette || grade.film.grain
  );
}

export function createCurveTable(points) {
  let segment = 0;
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes.at(-1);
    const a = slopes[i - 1], b = slopes[i];
    return a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    const x = i / 255;
    while (segment < points.length - 2 && x > points[segment + 1][0]) segment++;
    const [x0, y0] = points[segment], [x1, y1] = points[segment + 1];
    const distance = x1 - x0;
    const t = (x - x0) / distance, t2 = t * t, t3 = t2 * t;
    const y = (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * distance * tangents[segment]
      + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * distance * tangents[segment + 1];
    return clamp(y, Math.min(y0, y1), Math.max(y0, y1)) * 255;
  });
}

const lerp = (a, b, amount) => a + (b - a) * amount;
const wheelHue = (hue, channel) => Math.cos((hue - channel * 120) * Math.PI / 180);
const channels = ['red', 'green', 'blue'];
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function sampleLut(lut, r, g, b, output) {
  const last = lut.size - 1;
  const rr = clamp((r - lut.min[0]) / (lut.max[0] - lut.min[0])) * last;
  const gg = clamp((g - lut.min[1]) / (lut.max[1] - lut.min[1])) * last;
  const bb = clamp((b - lut.min[2]) / (lut.max[2] - lut.min[2])) * last;
  const x = Math.floor(rr), y = Math.floor(gg), z = Math.floor(bb);
  const fx = rr - x, fy = gg - y, fz = bb - z;
  const nx = Math.min(x + 1, last), ny = Math.min(y + 1, last), nz = Math.min(z + 1, last);
  const data = lut.values;
  if (lut.dimensions === 1) {
    output[0] = lerp(data[x * 3], data[nx * 3], fx);
    output[1] = lerp(data[y * 3 + 1], data[ny * 3 + 1], fy);
    output[2] = lerp(data[z * 3 + 2], data[nz * 3 + 2], fz);
    return;
  }
  const base = (lz, ly, lx) => ((lz * lut.size + ly) * lut.size + lx) * 3;
  const c000 = base(z, y, x), c100 = base(z, y, nx), c010 = base(z, ny, x), c110 = base(z, ny, nx);
  const c001 = base(nz, y, x), c101 = base(nz, y, nx), c011 = base(nz, ny, x), c111 = base(nz, ny, nx);
  for (let c = 0; c < 3; c++) {
    output[c] = lerp(lerp(lerp(data[c000 + c], data[c100 + c], fx), lerp(data[c010 + c], data[c110 + c], fx), fy),
      lerp(lerp(data[c001 + c], data[c101 + c], fx), lerp(data[c011 + c], data[c111 + c], fx), fy), fz);
  }
}

export function createGradeAdjuster(grade, width, height, sourceWidth = width) {
  if (!gradeIsActive(grade)) return null;
  const master = createCurveTable(grade.curves.master);
  const [red, green, blue] = channels.map(channel => createCurveTable(grade.curves[channel]));
  const mixerActive = grade.monochrome || grade.mixer.some(values => values.hue || values.saturation || values.lightness);
  const mixer = mixerActive ? Array.from({ length: 360 }, (_, hue) => {
    let h = 0, s = 0, l = 0, bw = 0, sum = 0;
    for (let i = 0; i < rangeCenters.length; i++) {
      const distance = Math.abs(hue - rangeCenters[i]);
      const weight = clamp(1 - Math.min(distance, 360 - distance) / 56);
      const member = grade.mixer[i];
      h += member.hue * weight;
      s += member.saturation * weight;
      l += member.lightness * weight;
      bw += grade.blackWhite[i] * weight;
      sum += weight;
    }
    return [h / sum, s / sum / 100, l / sum / 100, bw / sum / 100];
  }) : null;
  const wheels = gradeZones.map(zone => channels.map((_, index) =>
    wheelHue(grade.wheels[zone].hue, index) * grade.wheels[zone].amount / 320));
  const wheelsActive = gradeZones.some(zone => grade.wheels[zone].amount);
  const { film, lut, lutAmount } = grade;
  const lutResult = new Float64Array(3);
  const grainCell = Math.max(0.35, film.grainSize * width / sourceWidth);
  const colorFromHsl = (n, hue, s, l) => {
    const k = (n + hue / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };

  return (pixels, row = 0) => {
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      let r = red[master[pixels[i]]] / 255, g = green[master[pixels[i + 1]]] / 255, b = blue[master[pixels[i + 2]]] / 255;
      if (mixer) {
        const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
        if (delta > 0.00001) {
          const hue = ((60 * (max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4)) + 360) % 360;
          const [h, s, l, bw] = mixer[Math.floor(hue)];
          if (grade.monochrome) {
            const gray = clamp(lum(r, g, b) * (1 + bw * 0.8 * delta));
            r = lerp(r, gray, grade.monochromeAmount);
            g = lerp(g, gray, grade.monochromeAmount);
            b = lerp(b, gray, grade.monochromeAmount);
          }
          else if (h || s || l) {
            const light = (max + min) * 0.5;
            const nextLight = clamp(light + l * (l > 0 ? 1 - light : light) * delta);
            const nextSat = clamp(delta / (1 - Math.abs(2 * light - 1)) * (1 + s));
            const nextHue = (hue + h + 360) % 360;
            r = colorFromHsl(0, nextHue, nextSat, nextLight);
            g = colorFromHsl(8, nextHue, nextSat, nextLight);
            b = colorFromHsl(4, nextHue, nextSat, nextLight);
          }
        }
      }
      if (wheelsActive) {
        const y = lum(r, g, b);
        const weights = [(1 - y) ** 3, 4 * y * (1 - y), y ** 3];
        r += weights[0] * wheels[0][0] + weights[1] * wheels[1][0] + weights[2] * wheels[2][0];
        g += weights[0] * wheels[0][1] + weights[1] * wheels[1][1] + weights[2] * wheels[2][1];
        b += weights[0] * wheels[0][2] + weights[1] * wheels[1][2] + weights[2] * wheels[2][2];
      }
      if (lut && lutAmount) {
        sampleLut(lut, r, g, b, lutResult);
        r = lerp(r, lutResult[0], lutAmount / 100);
        g = lerp(g, lutResult[1], lutAmount / 100);
        b = lerp(b, lutResult[2], lutAmount / 100);
      }

      if (film.vignette || film.grain) {
        const p = i / 4;
        const x = p % width, y = row + Math.floor(p / width);
        if (film.vignette) {
          const distance = Math.hypot(x / width - 0.5, y / height - 0.5) * Math.SQRT2;
          const falloff = clamp((distance - film.midpoint / 100) / (film.feather / 100));
          const amount = falloff * falloff * (3 - 2 * falloff) * Math.abs(film.vignette) / 115;
          const target = film.vignette > 0 ? 1 : 0;
          r = lerp(r, target, amount);
          g = lerp(g, target, amount);
          b = lerp(b, target, amount);
        }
        if (film.grain) {
          let noise = Math.imul(Math.floor(x / grainCell) ^ 39119, 83492791)
            ^ Math.imul(Math.floor(y / grainCell) ^ 82937, 196613);
          noise = Math.imul(noise ^ (noise >>> 16), 2246822519);
          const grain = ((noise >>> 0) / 4294967295 - 0.5) * film.grain / 460;
          r += grain;
          g += grain;
          b += grain;
        }
      }
      pixels[i] = clamp(r) * 255;
      pixels[i + 1] = clamp(g) * 255;
      pixels[i + 2] = clamp(b) * 255;
    }
  };
}
