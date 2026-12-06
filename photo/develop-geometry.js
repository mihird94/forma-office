import { developSurface } from './develop-surface.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const option = (value, min, max, fallback = 0) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
export const cropRatios = { Original: 0, '1:1': 1, '3:2': 3 / 2, '2:3': 2 / 3, '4:3': 4 / 3, '4:5': 4 / 5, '16:9': 16 / 9, '9:16': 9 / 16, '5:7': 5 / 7 };

export function normalizeGeometry(input) {
  const left = option(input?.crop?.[0], 0, 0.98);
  const top = option(input?.crop?.[1], 0, 0.98);
  return {
    enabled: input?.enabled !== false,
    angle: option(input?.angle, -45, 45),
    vertical: option(input?.vertical, -75, 75),
    horizontal: option(input?.horizontal, -75, 75),
    crop: [left, top, option(input?.crop?.[2], left + 0.02, 1, 1), option(input?.crop?.[3], top + 0.02, 1, 1)],
  };
}

export const cropIsActive = crop => crop.some((point, index) => point !== (index < 2 ? 0 : 1));

export function geometryIsActive(geometry, includeBypassed = false) {
  return !!geometry && (includeBypassed || geometry.enabled) &&
    (geometry.angle || geometry.vertical || geometry.horizontal || cropIsActive(geometry.crop));
}

export function fitCropRatio(ratio, width, height) {
  if (!ratio || width <= 0 || height <= 0) return [0, 0, 1, 1];
  const x = Math.min(1, ratio / (width / height));
  const y = Math.min(1, (width / height) / ratio);
  return [(1 - x) / 2, (1 - y) / 2, (1 + x) / 2, (1 + y) / 2];
}

export function pixelCrop(crop, width, height) {
  const x = Math.min(width - 1, Math.round(crop[0] * width)), y = Math.min(height - 1, Math.round(crop[1] * height));
  return [x, y, Math.max(1, Math.round(crop[2] * width) - x), Math.max(1, Math.round(crop[3] * height) - y)];
}

// Project the source rectangle through a homography. The destination is
// kept in the existing layer coordinate space so annotations stay aligned.
export function perspectiveMap(vertical, horizontal, angle = 0) {
  const v = vertical / 350;
  const h = horizontal / 350;
  const x0 = -v, x1 = 1 + v, x2 = 1 - v, x3 = v;
  const y0 = -h, y1 = h, y2 = 1 - h, y3 = 1 + h;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const determinant = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / determinant;
  const f = (dx1 * dy3 - dx3 * dy1) / determinant;
  const a = x1 - x0 + g * x1, b = x3 - x0 + f * x3;
  const c = y1 - y0 + g * y1, d = y3 - y0 + f * y3;
  const radians = angle * Math.PI / 180, cosine = Math.cos(radians), sine = Math.sin(radians);
  return (u, v, width, height) => {
    const divisor = g * u + f * v + 1;
    const x = ((a * u + b * v + x0) / divisor - 0.5) * width;
    const y = ((c * u + d * v + y0) / divisor - 0.5) * height;
    return [width / 2 + cosine * x - sine * y, height / 2 + sine * x + cosine * y];
  };
}

function triangle(ctx, image, source, destination) {
  const [[sx0, sy0], [sx1, sy1], [sx2, sy2]] = source;
  const [[x0, y0], [x1, y1], [x2, y2]] = destination;
  const u = sx1 - sx0, v = sx2 - sx0, w = sy1 - sy0, z = sy2 - sy0;
  const determinant = u * z - v * w;
  const a = ((x1 - x0) * z - (x2 - x0) * w) / determinant;
  const b = ((y1 - y0) * z - (y2 - y0) * w) / determinant;
  const c = ((x2 - x0) * u - (x1 - x0) * v) / determinant;
  const d = ((y2 - y0) * u - (y1 - y0) * v) / determinant;

  ctx.save();
  ctx.beginPath();
  const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
  for (const [i, [x, y]] of destination.entries()) {
    const length = Math.max(1, Math.hypot(x - cx, y - cy));
    const px = x + (x - cx) * 1.25 / length, py = y + (y - cy) * 1.25 / length;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.clip();
  ctx.globalCompositeOperation = 'copy';
  ctx.setTransform(a, b, c, d, x0 - a * sx0 - c * sy0, y0 - b * sx0 - d * sy0);
  ctx.drawImage(image, 0, 0);
  ctx.restore();
}

export function applyGeometry(canvas, geometry) {
  if (!geometryIsActive(geometry)) return;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  if (geometry.angle || geometry.vertical || geometry.horizontal) {
    const source = developSurface();
    source.width = width;
    source.height = height;
    try {
      source.getContext('2d').drawImage(canvas, 0, 0);
      ctx.clearRect(0, 0, width, height);
      if (!geometry.vertical && !geometry.horizontal) {
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate(geometry.angle * Math.PI / 180);
        ctx.drawImage(source, -width / 2, -height / 2);
        ctx.restore();
      } else {
        const project = perspectiveMap(geometry.vertical, geometry.horizontal, geometry.angle);
        const cells = 20;
        const points = Array.from({ length: cells + 1 }, (_, y) => Array.from({ length: cells + 1 }, (_, x) =>
          project(x / cells, y / cells, width, height)));
        for (let y = 0; y < cells; y++) {
          for (let x = 0; x < cells; x++) {
            const ux = width * x / cells, vx = width * (x + 1) / cells;
            const uy = height * y / cells, vy = height * (y + 1) / cells;
            const a = points[y][x], b = points[y][x + 1], c = points[y + 1][x], d = points[y + 1][x + 1];
            triangle(ctx, source, [[ux, uy], [vx, uy], [ux, vy]], [a, b, c]);
            triangle(ctx, source, [[vx, uy], [vx, vy], [ux, vy]], [b, d, c]);
          }
        }
      }
    } finally {
      source.width = source.height = 1;
    }
  }
  if (cropIsActive(geometry.crop)) {
    const [x, y, w, h] = pixelCrop(geometry.crop, width, height);
    ctx.clearRect(0, 0, width, y);
    ctx.clearRect(0, y + h, width, height - y - h);
    ctx.clearRect(0, y, x, h);
    ctx.clearRect(x + w, y, width - x - w, h);
  }
}

export function estimateHorizon(pixels, width, height) {
  if (width < 20 || height < 20) return null;
  const sampleStride = Math.max(2, Math.round(width / 140));
  const margin = Math.max(3, Math.round(Math.min(width, height) * 0.08));
  const columns = [];
  const lumaAt = index => {
    const i = index * 4;
    return 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
  };
  for (let x = margin; x < width - margin; x += sampleStride) {
    const edges = [];
    for (let y = margin; y < height - margin; y++) {
      const p = y * width + x;
      if (pixels[p * 4 + 3] < 250) continue;
      const strength = Math.abs(lumaAt(p + width) - lumaAt(p - width));
      if (strength >= 16) edges.push({ y, strength });
    }
    edges.sort((a, b) => b.strength - a.strength);
    const peaks = [];
    for (const edge of edges) {
      if (peaks.every(other => Math.abs(edge.y - other.y) > 5)) peaks.push(edge);
      if (peaks.length >= 4) break;
    }
    if (peaks.length) columns.push({ x, peaks });
  }
  if (columns.length < Math.max(8, (width / sampleStride) * 0.2)) return null;
  const offset = Math.ceil(width * 0.15) + 4;
  const votes = new Float32Array(height + 2 * offset);
  const total = columns.reduce((sum, column) => sum + column.peaks[0].strength, 0);
  let best = 0, confidence = 0;
  for (let step = -60; step <= 60; step++) {
    const angle = step / 4;
    const slope = Math.tan(angle * Math.PI / 180);
    votes.fill(0);
    for (const { x, peaks } of columns) {
      const shift = offset - slope * (x - width / 2);
      for (const { y, strength } of peaks) votes[Math.round(y + shift)] += strength;
    }
    for (let i = 1; i < votes.length - 1; i++) {
      // A two-pixel band captures quantized edges without favoring
      // near-horizontal stair steps in the source.
      const density = votes[i] + (votes[i - 1] + votes[i + 1]) * 0.68;
      if (density > confidence) { confidence = density; best = angle; }
    }
  }
  return confidence / total >= 0.24 ? -best : null;
}

export function trimToDevelopCrop(canvas, geometry) {
  if (!geometry?.enabled || !cropIsActive(geometry.crop)) return canvas;
  const [x, y, width, height] = pixelCrop(geometry.crop, canvas.width, canvas.height);
  const cropped = developSurface();
  cropped.width = width;
  cropped.height = height;
  cropped.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, width, height);
  canvas.width = canvas.height = 1;
  return cropped;
}

