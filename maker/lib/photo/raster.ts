/** Small image tools on typed arrays, fast enough for phone photos. */
export type Map8 = { w: number; h: number; d: Uint8Array };
export type MapF = { w: number; h: number; d: Float32Array };
export type AnyMap = Map8 | MapF;
/** 3 by 3 matrix, row by row, for points [x, y, 1]. */
export type Mat = [number, number, number, number, number, number, number, number, number];

export const map8 = (w: number, h: number): Map8 => ({ w, h, d: new Uint8Array(w * h) });
export const mapF = (w: number, h: number): MapF => ({ w, h, d: new Float32Array(w * h) });

/** Brightness 0..255 from the picture's pixels. Colour detail in photos is coarser, so shapes are read from this. */
export function luma(rgba: ArrayLike<number>, w: number, h: number): Map8 {
  const out = map8(w, h), d = out.d;
  for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (77 * rgba[j] + 150 * rgba[j + 1] + 29 * rgba[j + 2] + 128) >> 8;
  return out;
}

/** Each pixel becomes the average of an n by n block. */
export function shrink(m: AnyMap, n: number): MapF {
  const w = Math.max(1, Math.floor(m.w / n)), h = Math.max(1, Math.floor(m.h / n)), out = mapF(w, h), k = 1 / (n * n);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let v = 0; v < n; v++) {
      let i = (y * n + v) * m.w;
      for (let x = 0; x < w; x++) for (let u = 0; u < n; u++) out.d[row + x] += m.d[i++];
    }
    for (let x = 0; x < w; x++) out.d[row + x] *= k;
  }
  return out;
}

/** Running average over 2r+1 pixels in both directions, repeated; three rounds are close to a Gaussian. */
export function blur(m: MapF, sigma: number, rounds = 3): MapF {
  if (sigma < 0.3) return m;
  if (sigma < 1.6) return gauss(m, sigma);
  const r = Math.max(1, Math.round((Math.sqrt((12 * sigma * sigma) / rounds + 1) - 1) / 2));
  let a = m, b = mapF(m.w, m.h);
  for (let i = 0; i < rounds; i++) {
    boxRows(a, b, r);
    const t = i ? a : mapF(m.w, m.h);
    boxColumns(b, t, r);
    a = t;
    if (i === 0) b = mapF(m.w, m.h);
  }
  return a;
}
function boxRows(a: MapF, b: MapF, r: number) {
  const { w, h } = a, k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let sum = a.d[o] * (r + 1);
    for (let i = 1; i <= r; i++) sum += a.d[o + Math.min(w - 1, i)];
    for (let x = 0; x < w; x++) {
      b.d[o + x] = sum * k;
      sum += a.d[o + Math.min(w - 1, x + r + 1)] - a.d[o + Math.max(0, x - r)];
    }
  }
}
function boxColumns(a: MapF, b: MapF, r: number) {
  const { w, h } = a, k = 1 / (2 * r + 1), sum = new Float64Array(w);
  for (let x = 0; x < w; x++) sum[x] = a.d[x] * (r + 1);
  for (let i = 1; i <= r; i++) for (let x = 0, o = Math.min(h - 1, i) * w; x < w; x++) sum[x] += a.d[o + x];
  for (let y = 0; y < h; y++) {
    const o = y * w, add = Math.min(h - 1, y + r + 1) * w, drop = Math.max(0, y - r) * w;
    for (let x = 0; x < w; x++) {
      b.d[o + x] = sum[x] * k;
      sum[x] += a.d[add + x] - a.d[drop + x];
    }
  }
}
function gauss(m: MapF, sigma: number): MapF {
  const r = Math.max(1, Math.ceil(sigma * 2.6)), k = Float32Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const total = k.reduce((a, b) => a + b, 0);
  for (let i = 0; i < k.length; i++) k[i] /= total;
  const { w, h } = m, a = mapF(w, h), out = mapF(w, h);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w; x < w; x++) {
    let s = 0;
    if (x >= r && x < w - r) for (let i = -r; i <= r; i++) s += k[i + r] * m.d[o + x + i];
    else for (let i = -r; i <= r; i++) s += k[i + r] * m.d[o + Math.min(w - 1, Math.max(0, x + i))];
    a.d[o + x] = s;
  }
  for (let y = 0; y < h; y++) for (let i = -r; i <= r; i++) {
    const from = Math.min(h - 1, Math.max(0, y + i)) * w, o = y * w, f = k[i + r];
    for (let x = 0; x < w; x++) out.d[o + x] += f * a.d[from + x];
  }
  return out;
}

/** Highest (or lowest) value within r pixels, square window, in time that does not depend on r. */
export function extreme(m: MapF, r: number, high: boolean): MapF {
  return extremeOneWay(extremeOneWay(m, r, high, true), r, high, false);
}
function extremeOneWay(m: MapF, r: number, high: boolean, rows: boolean): MapF {
  if (r < 1) return m;
  const { w, h } = m, out = mapF(w, h), n = rows ? w : h, lines = rows ? h : w, step = rows ? 1 : w, k = 2 * r + 1;
  const pad = n + 2 * r, len = Math.ceil(pad / k) * k, v = new Float32Array(len), g = new Float32Array(len), e = new Float32Array(len), edge = high ? -Infinity : Infinity;
  for (let line = 0; line < lines; line++) {
    const o = rows ? line * w : line;
    v.fill(edge);
    for (let i = 0; i < n; i++) v[i + r] = m.d[o + i * step];
    if (high) {
      for (let i = 0; i < len; i++) g[i] = i % k ? Math.max(g[i - 1], v[i]) : v[i];
      for (let i = len - 1; i >= 0; i--) e[i] = (i + 1) % k && i < len - 1 ? Math.max(e[i + 1], v[i]) : v[i];
      for (let i = 0; i < n; i++) out.d[o + i * step] = Math.max(e[i], g[Math.min(len - 1, i + 2 * r)]);
    } else {
      for (let i = 0; i < len; i++) g[i] = i % k ? Math.min(g[i - 1], v[i]) : v[i];
      for (let i = len - 1; i >= 0; i--) e[i] = (i + 1) % k && i < len - 1 ? Math.min(e[i + 1], v[i]) : v[i];
      for (let i = 0; i < n; i++) out.d[o + i * step] = Math.min(e[i], g[Math.min(len - 1, i + 2 * r)]);
    }
  }
  return out;
}

/** Value between pixels. Pixel centres are at whole numbers. */
export function sample(m: AnyMap, x: number, y: number): number {
  const cx = Math.min(m.w - 1, Math.max(0, x)), cy = Math.min(m.h - 1, Math.max(0, y));
  const x0 = Math.min(m.w - 2, Math.floor(cx)), y0 = Math.min(m.h - 2, Math.floor(cy)), fx = cx - x0, fy = cy - y0, i = y0 * m.w + x0;
  return (m.d[i] * (1 - fx) + m.d[i + 1] * fx) * (1 - fy) + (m.d[i + m.w] * (1 - fx) + m.d[i + m.w + 1] * fx) * fy;
}

export const apply = (m: Mat, x: number, y: number): [number, number] => {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
};
export const times = (a: Mat, b: Mat): Mat => {
  const out = new Array(9).fill(0) as Mat;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return out;
};
export function inverse(m: Mat): Mat {
  const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((v) => v / det) as Mat;
}
/** The matrix that takes four points to four others. */
export function fourPoints(from: [number, number][], to: [number, number][]): Mat {
  const rows: number[][] = [];
  from.forEach(([x, y], i) => {
    const [u, v] = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  return [...solve(rows), 1] as Mat;
}
/** Solves a small set of linear equations given as rows with the right-hand side last. */
export function solve(rows: number[][]): number[] {
  const n = rows.length, a = rows.map((r) => r.slice());
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = 0; r < n; r++) {
      if (r === c || !a[r][c]) continue;
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}

/** Redraws a picture: every output pixel looks up its place in the source through `m`. Shrinks cleanly. */
export function warp(src: AnyMap, m: Mat, w: number, h: number): MapF {
  const [x0, y0] = apply(m, w / 2, h / 2), [x1, y1] = apply(m, w / 2 + 1, h / 2), [x2, y2] = apply(m, w / 2, h / 2 + 1);
  const step = Math.sqrt(Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)));
  let from: AnyMap = src, k = 1;
  while (step / k >= 1.8) {
    from = shrink(from, 2);
    k *= 2;
  }
  const out = mapF(w, h), shift = (k - 1) / 2;
  for (let y = 0, i = 0; y < h; y++) {
    let X = m[1] * y + m[2], Y = m[4] * y + m[5], W = m[7] * y + m[8];
    for (let x = 0; x < w; x++, i++, X += m[0], Y += m[3], W += m[6]) out.d[i] = sample(from, (X / W - shift) / k, (Y / W - shift) / k);
  }
  return out;
}

/** The value below which `part` (0..1) of a spread of samples lies. */
export function percentile(d: ArrayLike<number>, part: number, every = 1): number {
  const s = new Float32Array(Math.ceil(d.length / every));
  for (let i = 0, j = 0; i < d.length; i += every) s[j++] = d[i];
  s.sort();
  return s.length ? s[Math.min(s.length - 1, Math.floor(part * s.length))] : 0;
}
