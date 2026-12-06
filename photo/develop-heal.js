const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const num = (value, min, max, fallback) => Number.isFinite(value) ? clamp(value, min, max) : fallback;

export function normalizeSpots(values) {
  if (!Array.isArray(values)) return [];
  return values.slice(0, 120).filter(spot => spot && typeof spot === 'object').map(spot => ({
    x: num(spot.x, 0, 1, 0.5),
    y: num(spot.y, 0, 1, 0.5),
    sx: num(spot.sx, 0, 1, 0.5),
    sy: num(spot.sy, 0, 1, 0.5),
    radius: num(spot.radius, 0.003, 0.15, 0.02),
    feather: num(spot.feather, 0, 100, 55),
  }));
}

function ringStats(pixels, width, height, cx, cy, rPx) {
  const inner = Math.max(1, rPx * 1.05);
  const outer = Math.max(inner + 1.5, rPx * 1.45);
  const x0 = Math.max(0, Math.floor(cx - outer));
  const x1 = Math.min(width - 1, Math.ceil(cx + outer));
  const y0 = Math.max(0, Math.floor(cy - outer));
  const y1 = Math.min(height - 1, Math.ceil(cy + outer));
  let sr = 0, sg = 0, sb = 0, sr2 = 0, sg2 = 0, sb2 = 0, count = 0;
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy;
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, dy);
      if (d < inner || d > outer) continue;
      const i = (y * width + x) * 4;
      if (pixels[i + 3] < 16) continue;
      const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      sr += r; sg += g; sb += b;
      sr2 += r * r; sg2 += g * g; sb2 += b * b;
      count++;
    }
  }
  if (!count) return { r: 0, g: 0, b: 0, variance: 1e9, count: 0 };
  const mr = sr / count, mg = sg / count, mb = sb / count;
  const variance = (sr2 / count - mr * mr) + (sg2 / count - mg * mg) + (sb2 / count - mb * mb);
  return { r: mr, g: mg, b: mb, variance, count };
}

export function pickHealSource(pixels, width, height, nx, ny, radius) {
  const rPx = Math.max(2, radius * Math.min(width, height));
  const cx = clamp(nx) * width, cy = clamp(ny) * height;
  const targetStats = ringStats(pixels, width, height, cx, cy, rPx);
  const dist = Math.max(rPx * 2.4, 6);
  const margin = clamp((rPx + 2) / Math.max(1, Math.min(width, height)), 0.01, 0.45);
  let best = [clamp(nx + 0.06, margin, 1 - margin), clamp(ny, margin, 1 - margin)];
  let bestScore = Infinity;

  for (let k = 0; k < 8; k++) {
    const angle = (k * Math.PI) / 4;
    const candX = cx + Math.cos(angle) * dist;
    const candY = cy + Math.sin(angle) * dist;
    if (candX < rPx || candX > width - rPx || candY < rPx || candY > height - rPx) continue;
    const stats = ringStats(pixels, width, height, candX, candY, rPx);
    if (!stats.count) continue;
    const colorDiff = Math.hypot(stats.r - targetStats.r, stats.g - targetStats.g, stats.b - targetStats.b);
    const score = colorDiff + Math.sqrt(Math.max(0, stats.variance)) * 0.65;
    if (score < bestScore) {
      bestScore = score;
      best = [clamp(candX / width, 0, 1), clamp(candY / height, 0, 1)];
    }
  }
  return best;
}

const smoothstep = (edge0, edge1, x) => {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
};

export function applySpotHeal(canvas, spots) {
  const list = normalizeSpots(spots);
  if (!list.length || !canvas?.width || !canvas?.height) return;
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const minSide = Math.min(width, height);

  for (const spot of list) {
    const rPx = Math.max(2, spot.radius * minSide);
    const tx = spot.x * width, ty = spot.y * height;
    const sx = spot.sx * width, sy = spot.sy * height;
    const reach = Math.ceil(rPx * 1.55);

    const tX0 = Math.max(0, Math.floor(tx - reach)), tY0 = Math.max(0, Math.floor(ty - reach));
    const tX1 = Math.min(width - 1, Math.ceil(tx + reach)), tY1 = Math.min(height - 1, Math.ceil(ty + reach));
    const tW = tX1 - tX0 + 1, tH = tY1 - tY0 + 1;
    if (tW <= 0 || tH <= 0) continue;

    const sX0 = Math.max(0, Math.floor(sx - reach)), sY0 = Math.max(0, Math.floor(sy - reach));
    const sX1 = Math.min(width - 1, Math.ceil(sx + reach)), sY1 = Math.min(height - 1, Math.ceil(sy + reach));
    const sW = sX1 - sX0 + 1, sH = sY1 - sY0 + 1;
    if (sW <= 0 || sH <= 0) continue;

    const targetBox = ctx.getImageData(tX0, tY0, tW, tH);
    const sourceBox = ctx.getImageData(sX0, sY0, sW, sH);
    const tLocalX = tx - tX0, tLocalY = ty - tY0;
    const sLocalX = sx - sX0, sLocalY = sy - sY0;
    const tRing = ringStats(targetBox.data, tW, tH, tLocalX, tLocalY, rPx);
    const sRing = ringStats(sourceBox.data, sW, sH, sLocalX, sLocalY, rPx);
    const dR = tRing.count && sRing.count ? tRing.r - sRing.r : 0;
    const dG = tRing.count && sRing.count ? tRing.g - sRing.g : 0;
    const dB = tRing.count && sRing.count ? tRing.b - sRing.b : 0;

    const featherFrac = clamp(spot.feather / 100, 0.05, 0.98);
    const inner = rPx * (1 - featherFrac);
    const dst = targetBox.data, src = sourceBox.data;

    for (let py = 0; py < tH; py++) {
      const dy = py - tLocalY;
      for (let px = 0; px < tW; px++) {
        const dx = px - tLocalX;
        const dist = Math.hypot(dx, dy);
        if (dist > rPx) continue;
        const srcX = clamp(Math.round(sLocalX + dx), 0, sW - 1);
        const srcY = clamp(Math.round(sLocalY + dy), 0, sH - 1);
        const si = (srcY * sW + srcX) * 4;
        const di = (py * tW + px) * 4;
        if (dst[di + 3] === 0 || src[si + 3] === 0) continue;
        const weight = 1 - smoothstep(inner, rPx, dist);
        dst[di] = clamp(Math.round(dst[di] + ((clamp(src[si] + dR, 0, 255)) - dst[di]) * weight), 0, 255);
        dst[di + 1] = clamp(Math.round(dst[di + 1] + ((clamp(src[si + 1] + dG, 0, 255)) - dst[di + 1]) * weight), 0, 255);
        dst[di + 2] = clamp(Math.round(dst[di + 2] + ((clamp(src[si + 2] + dB, 0, 255)) - dst[di + 2]) * weight), 0, 255);
      }
    }
    ctx.putImageData(targetBox, tX0, tY0);
  }
}
