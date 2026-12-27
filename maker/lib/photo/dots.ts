import { blur, percentile, solve, type MapF } from "./raster";

/**
 * Dotted paper. Its dots are as dark as a pencil and would be taken for full stops and the dots of i and j. They stand in an
 * even grid, so the grid is looked for, also where writing covers it, and its dots are divided out of the ink.
 */
type Dot = { x: number; y: number; dark: number };
type Node = Dot & { i: number; j: number };
export type Grid = { nodes: { x: number; y: number }[]; /** How many of the places where nothing is written show a dot. */ share: number; seen: Dot[] };

const RING = Array.from({ length: 16 }, (_, k) => [Math.cos((k * Math.PI) / 8), Math.sin((k * Math.PI) / 8)]);
const ringOf = ({ w, h, d }: MapF, x: number, y: number, r: number) => {
  let most = 0;
  for (const [u, v] of RING) {
    const X = Math.round(x + u * r), Y = Math.round(y + v * r);
    if (X >= 0 && Y >= 0 && X < w && Y < h) most = Math.max(most, d[Y * w + X]);
  }
  return most;
};

/** Small round marks with bare paper all around them. */
function alone(soft: MapF, least: number, r: number): Dot[] {
  const { w, h, d } = soft, out: Dot[] = [], edge = Math.ceil(r) + 2;
  for (let y = edge; y < h - edge; y++) for (let x = edge; x < w - edge; x++) {
    const i = y * w + x, v = d[i];
    if (v < least || v < d[i - 1] || v <= d[i + 1] || v < d[i - w] || v <= d[i + w] || v < d[i - w - 1] || v < d[i - w + 1] || v <= d[i + w - 1] || v <= d[i + w + 1] || ringOf(soft, x, y, r) > 0.45 * v) continue;
    const top = (a: number, b: number) => (a - 2 * v + b ? (0.5 * (a - b)) / (a - 2 * v + b) : 0);
    out.push({ x: x + top(d[i - 1], d[i + 1]), y: y + top(d[i - w], d[i + w]), dark: v });
  }
  return out;
}

/** Best fitting smooth bend of the grid: x or y as a polynomial of column and row, by least squares. */
function smooth(at: Node[], of: (n: Node) => number): (i: number, j: number) => number {
  const s = 1 / Math.max(1, ...at.map((n) => Math.max(Math.abs(n.i), Math.abs(n.j)))), terms = (i: number, j: number) => [1, i * s, j * s, i * j * s * s, i * i * s * s, j * j * s * s], K = 6;
  const rows = Array.from({ length: K }, () => new Array<number>(K + 1).fill(0));
  for (const n of at) {
    const t = terms(n.i, n.j);
    for (let a = 0; a < K; a++) {
      for (let b = 0; b < K; b++) rows[a][b] += t[a] * t[b];
      rows[a][K] += t[a] * of(n);
    }
  }
  for (let a = 0; a < K; a++) rows[a][a] += 1e-6 * at.length;
  const f = solve(rows);
  return (i, j) => terms(i, j).reduce((sum, t, a) => sum + t * f[a], 0);
}

/** The grid of the paper's dots, or nothing when there is none. `size` is the usual height of the writing. */
export function findDots(ink: MapF, noise: number, size: number): Grid | null {
  const { w, h } = ink, r = 0.2 * size, soft = blur(ink, 1.2), all = alone(soft, Math.max(0.02, 2.5 * noise), r);
  if (all.length < 24) return null;
  // Buckets, to find quickly what is near a place.
  const B = Math.ceil(size / 2), wide = Math.ceil(w / B) + 1, box = new Map<number, Dot[]>();
  for (const q of all) {
    const k = Math.floor(q.y / B) * wide + Math.floor(q.x / B);
    box.set(k, [...(box.get(k) ?? []), q]);
  }
  const near = (x: number, y: number, far: number): Dot | null => {
    let best: Dot | null = null, d = far;
    for (let v = Math.floor((y - far) / B); v <= Math.floor((y + far) / B); v++) for (let u = Math.floor((x - far) / B); u <= Math.floor((x + far) / B); u++) for (const q of box.get(v * wide + u) ?? []) {
      const e = Math.hypot(q.x - x, q.y - y);
      if (e < d) [best, d] = [q, e];
    }
    return best;
  };
  // The step from dot to dot: the smallest one at which nearly as many dots as at the best have others on several sides.
  const some = all.filter((_, i) => i % Math.ceil(all.length / 300) === 0), sides = [[1, 0], [0, 1], [-1, 0], [0, -1]], steps = Array.from({ length: 48 }, (_, k) => size * 0.45 * 1.05 ** k);
  const score = steps.map((s) => some.filter((q) => sides.filter(([u, v]) => near(q.x + u * s, q.y + v * s, 0.09 * s)).length >= 3).length), top = Math.max(...score);
  if (top < Math.max(6, 0.12 * some.length)) return null;
  let k = score.findIndex((v) => v >= 0.6 * top);
  while (k + 1 < score.length && score[k + 1] > score[k]) k++;
  const step = steps[k];

  // Grown from the dot with the most company, from neighbour to neighbour, across gaps of up to three.
  const company = (q: Dot) => [-2, -1, 0, 1, 2].reduce((n, u) => n + [-2, -1, 0, 1, 2].filter((v) => near(q.x + u * step, q.y + v * step, 0.12 * step)).length, 0);
  const start = some.reduce((m, q) => (company(q) > company(m) ? q : m)), found = new Map<string, Node>(), tried = new Set<string>(["0,0"]);
  type Way = { i: number; j: number; x: number; y: number; u: [number, number]; v: [number, number]; gone: number };
  const queue: Way[] = [{ i: 0, j: 0, x: start.x, y: start.y, u: [step, 0], v: [0, step], gone: 0 }];
  found.set("0,0", { ...start, i: 0, j: 0 });
  for (let at = 0; at < queue.length && at < 40000; at++) {
    const { i, j, x, y, u, v, gone } = queue[at];
    for (const [a, b] of sides) {
      const I = i + a, J = j + b, key = `${I},${J}`, X = x + a * u[0] + b * v[0], Y = y + a * u[1] + b * v[1];
      if (found.has(key) || (gone && tried.has(key)) || X < 0 || Y < 0 || X >= w || Y >= h) continue;
      tried.add(key);
      const q = near(X, Y, (0.13 + 0.04 * gone) * step);
      if (!q) {
        if (gone < 3) queue.push({ i: I, j: J, x: X, y: Y, u, v, gone: gone + 1 });
        continue;
      }
      found.set(key, { ...q, i: I, j: J });
      // Seen at an angle the steps change slowly over the page.
      const turn = (s: [number, number], n: number): [number, number] => (n ? [s[0] + (0.25 * n * (q.x - X)) / (1 + gone), s[1] + (0.25 * n * (q.y - Y)) / (1 + gone)] : s);
      queue.push({ i: I, j: J, x: q.x, y: q.y, u: turn(u, a), v: turn(v, b), gone: 0 });
    }
  }
  let seen = [...found.values()];
  const dark = percentile(seen.map((n) => n.dark), 0.5);
  seen = seen.filter((n) => n.dark > 0.4 * dark && n.dark < 2 * dark);
  if (seen.length < 20) return null;
  const fit = (v: Node[]) => [smooth(v, (n) => n.x), smooth(v, (n) => n.y)], off = ([fx, fy]: ReturnType<typeof fit>) => (n: Node) => Math.hypot(n.x - fx(n.i, n.j), n.y - fy(n.i, n.j));
  // Once more without those that do not follow: crumbs and full stops.
  const far = off(fit(seen));
  seen = seen.filter((n) => far(n) < 0.12 * step);
  if (seen.length < 20) return null;
  const last = fit(seen), miss = percentile(seen.map(off(last)), 0.5), is = seen.map((n) => n.i), js = seen.map((n) => n.j), [i0, i1, j0, j1] = [Math.min(...is), Math.max(...is), Math.min(...js), Math.max(...js)];
  if (i1 - i0 < 3 || j1 - j0 < 2 || miss > 0.06 * step) return null;

  const nodes: Grid["nodes"] = [];
  let there = 0, gone = 0;
  const own = new Map(seen.map((n) => [`${n.i},${n.j}`, n]));
  for (let j = j0 - 2; j <= j1 + 2; j++) for (let i = i0 - 2; i <= i1 + 2; i++) {
    const q = own.get(`${i},${j}`);
    if (q) {
      nodes.push({ x: q.x, y: q.y });
      there++;
      continue;
    }
    // Under the writing: where the bend says, moved as its neighbours are.
    let x = last[0](i, j), y = last[1](i, j), sx = 0, sy = 0, n = 0.5;
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const m = own.get(`${i + a},${j + b}`);
      if (m) sx += m.x - last[0](m.i, m.j), sy += m.y - last[1](m.i, m.j), n++;
    }
    x += sx / n, y += sy / n;
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) continue;
    nodes.push({ x, y });
    const v = Math.round(y) * w + Math.round(x);
    if (i >= i0 && i <= i1 && j >= j0 && j <= j1 && ink.d[v] !== 0 && ringOf(soft, x, y, r) < 0.45 * dark && soft.d[v] < 0.4 * dark) gone++;
  }
  const share = there / (there + gone);
  return share < 0.6 ? null : { nodes, share, seen };
}

/** Divides the dots out of the ink, so that a stroke across a dot stays whole. Changes `ink` in place. */
export function removeDots(ink: MapF, grid: Grid, size: number): void {
  const { w, h, d } = ink, R = Math.ceil(0.17 * size), n = 2 * R + 1, look = new Float32Array(n * n), some = grid.seen.filter((_, i) => i % Math.ceil(grid.seen.length / 200) === 0);
  const read = (x: number, y: number) => {
    const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, i = Y * w + X;
    return X < 0 || Y < 0 || X + 1 >= w || Y + 1 >= h ? 0 : (d[i] * (1 - f) + d[i + 1] * f) * (1 - g) + (d[i + w] * (1 - f) + d[i + w + 1] * f) * g;
  };
  // What a dot of this paper looks like; the upper values, as some are printed darker than others.
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) look[v * n + u] = percentile(some.map((q) => read(q.x + u - R, q.y + v - R)), 0.7);
  const dark = Math.max(...look);
  for (const { x, y } of grid.nodes) {
    let rest = 0, beside = 0;
    for (let Y = Math.max(0, Math.ceil(y - R)); Y <= Math.min(h - 1, Math.floor(y + R)); Y++) for (let X = Math.max(0, Math.ceil(x - R)); X <= Math.min(w - 1, Math.floor(x + R)); X++) {
      const u = X - x + R, v = Y - y + R, a = Math.min(n - 2, Math.floor(u)), b = Math.min(n - 2, Math.floor(v)), f = u - a, g = v - b, i = Y * w + X;
      const dot = (look[b * n + a] * (1 - f) + look[b * n + a + 1] * f) * (1 - g) + (look[(b + 1) * n + a] * (1 - f) + look[(b + 1) * n + a + 1] * f) * g;
      if (d[i] === 0) continue;
      if (dot > 0.06 * dark) d[i] = Math.max(1e-6, 1 - (1 - d[i]) / (1 - Math.min(0.85, dot)));
      if (Math.hypot(X - x, Y - y) < 0.7 * R) rest = Math.max(rest, d[i]);
      else beside = Math.max(beside, d[i]);
    }
    // Where only the dot was, whatever is left of it goes too.
    if (rest < 0.8 * dark && beside < 0.35 * dark) for (let Y = Math.max(0, Math.ceil(y - R)); Y <= Math.min(h - 1, Math.floor(y + R)); Y++) for (let X = Math.max(0, Math.ceil(x - R)); X <= Math.min(w - 1, Math.floor(x + R)); X++) if (d[Y * w + X] !== 0) d[Y * w + X] = 1e-6;
  }
}
