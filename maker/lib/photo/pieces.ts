import { median } from "../pen/geom";
import { blobs, type Blob } from "./ink";
import type { Map8, MapF } from "./raster";

/**
 * The smallest units of writing: separate marks, and joined-up marks cut wherever only one thin stroke crosses. A letter
 * is one piece or a few neighbouring ones; which ones is decided later, by comparing with the text.
 */
export type Piece = {
  /** Its value in `Pieces.map`. Pieces are numbered in reading order, so a letter is a run of numbers. */
  id: number;
  line: number;
  x0: number; y0: number; x1: number; y1: number;
  /** Number of pixels. */
  size: number;
  /** Middle, with the lean of the writing taken out. */
  mid: number;
  /** The pieces it was cut from on either side, 0 for none. */
  prev: number;
  next: number;
};
export type Pieces = { map: Int32Array; w: number; h: number; list: Piece[]; lines: number; lean: number; middles: LineShape[] };
/** Height of the middle of a line of writing at x. */
export type LineShape = (x: number) => number;

/** How far the writing leans: pixels to the right for each pixel up. Upright strokes line up best when it is taken out. */
export function leanOf(on: Map8, list: Blob[], label: Int32Array, size: number): number {
  const some = list.filter((b) => b.y1 - b.y0 > size * 0.8 && b.y1 - b.y0 < size * 3.5).slice(0, 90), columns = new Float32Array(4096);
  let best = 0, most = -1;
  for (let k = -5; k <= 12; k++) {
    const lean = k * 0.07;
    let sum = 0;
    for (const b of some) {
      const h = b.y1 - b.y0, off = Math.ceil(Math.abs(lean) * h) + 1, n = Math.min(4095, b.x1 - b.x0 + 2 * off + 2);
      columns.fill(0, 0, n + 1);
      for (let y = b.y0; y <= b.y1; y++) {
        const shift = off + lean * (y - b.y0) - (lean > 0 ? lean * h : 0) + (lean > 0 ? off - 1 : 0) - b.x0;
        for (let x = b.x0; x <= b.x1; x++) if (label[y * on.w + x] === b.id) columns[Math.min(n, Math.max(0, Math.round(x + shift)))]++;
      }
      let e = 0;
      for (let i = 0; i <= n; i++) e += columns[i] ** 2;
      sum += Math.sqrt(e / b.size);
    }
    sum *= 1 - 0.012 * Math.abs(k);
    if (sum > most) [most, best] = [sum, lean];
  }
  return best;
}

/**
 * Follows the lines of writing: gentle curves through the middles of the small letters. The feet of the letters are what
 * lines up best, so a tall letter is measured from its foot, or from its top if that fits better, as in g and p.
 */
export function findLines(list: Blob[], size: number, width: number, expect = 0): LineShape[] {
  const half = 0.36 * size, letters = list.filter((b) => b.y1 - b.y0 > size * 0.42 && b.y1 - b.y0 < size * 3.2).map((b) => {
    const h = b.y1 - b.y0, mid = (b.y0 + b.y1) / 2;
    return { x: (b.x0 + b.x1) / 2, y0: b.y0, y1: b.y1, w: Math.min(4, 0.5 + (b.x1 - b.x0) / size), spots: h < 2.7 * half ? [mid] : [b.y1 - half, b.y0 + half] };
  });
  type L = (typeof letters)[0];
  if (!letters.length) return [];
  const cx = width / 2, narrow = 0.15 * size, bell = (d: number) => Math.exp(-(d * d) / (2 * narrow * narrow)), says = (l: L, y: number) => Math.max(bell(l.spots[0] - y), l.spots.length > 1 ? 0.6 * bell(l.spots[1] - y) : 0);
  // One line after another: the height most letters agree on. Those letters are then spoken for, so they make no second line.
  const all = letters.flatMap((l) => l.spots), top = Math.min(...all) - size, n = Math.ceil((Math.max(...all) + size - top) / 2);
  type Line = { y: number; slope: number; bend: number };
  let lines: Line[] = [], free = letters.slice(), first = 0;
  while (free.length && lines.length < 60) {
    let best = 0, most = -1;
    for (let i = 0; i <= n; i++) {
      const y = top + i * 2, sum = free.reduce((s, l) => s + l.w * says(l, y), 0);
      if (sum > most) [most, best] = [sum, y];
    }
    first ||= most;
    if (most < Math.max(0.5, 0.04 * first)) break;
    // The middle of a line runs through its own letters, long tails and all, and through few others.
    const left = free.filter((l) => l.y0 > best + 0.1 * size || l.y1 < best - 0.1 * size);
    if (left.length === free.length) break;
    if (!lines.some((l) => Math.abs(l.y - best) < 0.5 * size)) lines.push({ y: best, slope: 0, bend: 0 });
    free = left;
  }
  lines.sort((a, b) => a.y - b.y);
  const at = (l: Line, x: number) => l.y + l.slope * (x - cx) + l.bend * (x - cx) ** 2, far = (l: Line, p: L) => Math.min(Math.abs(p.spots[0] - at(l, p.x)), p.spots.length > 1 ? Math.abs(p.spots[1] - at(l, p.x)) + 0.12 * size : Infinity);
  for (let round = 0; round < 12; round++) {
    const mine = lines.map(() => [] as L[]);
    for (const p of letters) {
      let k = 0;
      lines.forEach((l, i) => far(l, p) < far(lines[k], p) && (k = i));
      if (far(lines[k], p) < size * 0.9) mine[k].push(p);
    }
    // Neighbouring lines bend and tilt alike, so weak lines borrow from strong ones.
    const strong = lines.filter((_, k) => mine[k].length > 6), usual = median(strong.map((l) => l.slope)), bow = median(strong.map((l) => l.bend));
    lines.forEach((l, k) => {
      const m = mine[k];
      if (!m.length) return;
      const s = size * size * 0.03, span = width * width, quad = m.length > 11;
      // Weighted least squares for y = a + b·x + c·x², pulled towards the slope and bend the lines have in common.
      const A = [[0, 0, 0, 0], [0, 30 * 30 * size * size * 0.35, 0, usual * 30 * 30 * size * size * 0.35], [0, 0, quad ? span * span * 0.012 : 1e18, (quad ? span * span * 0.012 : 1e18) * (quad ? bow : 0)]];
      for (const p of m) {
        const u = p.x - cx, near = Math.abs(p.spots[0] - at(l, p.x)) <= Math.abs((p.spots[1] ?? Infinity) - at(l, p.x)) + 0.12 * size ? p.spots[0] : p.spots[1], r = near - at(l, p.x), w = (p.w * s) / (s + r * r), v = [1, u, u * u];
        for (let i = 0; i < 3; i++) {
          for (let j = 0; j < 3; j++) A[i][j] += w * v[i] * v[j];
          A[i][3] += w * v[i] * near;
        }
      }
      [l.y, l.slope, l.bend] = solve3(A);
    });
    const kept = lines.map((l, k) => ({ l, m: mine[k], weight: mine[k].reduce((sum, p) => sum + p.w, 0) })).filter((q) => q.m.length);
    lines = kept.map((q) => q.l);
    if (round < 2 || kept.length < 2) continue;
    // Lines of writing keep their distance. Marks at other heights, like , and ", or tails of g and y, seem to make lines
    // of their own; those are far closer to a real line than the others are to each other.
    const gaps = kept.slice(1).map((q, k) => {
      const [less, more] = q.weight < kept[k].weight ? [q, kept[k]] : [kept[k], q], x = less.m.reduce((sum, p) => sum + p.x, 0) / less.m.length;
      return { gap: Math.abs(at(q.l, x) - at(kept[k].l, x)), less, more };
    });
    const step = usualStep(gaps.map((g) => [g.gap, Math.sqrt(g.less.weight)]), size), odd = gaps.filter((g) => g.gap < step * 0.5 || (g.less.weight < 2.2 && g.gap < step * 0.8)).sort((a, b) => a.gap - b.gap)[0];
    if (odd) lines = lines.filter((l) => l !== odd.less.l);
    // One or two more than the text has: loose tails and dots of broken letters can add up to a light line between two others.
    else if (expect > 2 && lines.length > expect && lines.length < expect + 3) {
      const extra = gaps.filter((g) => g.gap < step * 0.75 && g.less.weight < 0.4 * g.more.weight).sort((a, b) => a.less.weight - b.less.weight)[0];
      if (extra) lines = lines.filter((l) => l !== extra.less.l);
    }
  }
  return lines.map((l) => (x: number) => at(l, x));
}
/** The usual distance between lines, from distances that also include far too small ones. Weighted, so that full lines count for more. */
function usualStep(gaps: [number, number][], size: number): number {
  const real = gaps.filter(([g]) => g > 0.6 * size).sort((a, b) => a[0] - b[0]), all = real.reduce((sum, g) => sum + g[1], 0);
  let sum = 0;
  for (const [g, w] of real) if ((sum += w) >= all / 2) return g;
  return 1.3 * size;
}
function solve3(a: number[][]): [number, number, number] {
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = a[r][c] / a[c][c];
      for (let k = c; k < 4; k++) a[r][k] -= f * a[c][k];
    }
  }
  return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]];
}

/** Heights at which to look for places to cut, from the middle of the line, in usual heights. */
const LOOK = [-0.36, -0.24, -0.12, 0, 0.12, 0.24, 0.36];
/**
 * Places where joined-up writing could be parted: paths from top to bottom that bend to cross as little ink as they can,
 * and cross no more than about one stroke. `ink` holds w × h cells, 1 for ink; `rows` are the heights at which to look for them.
 */
function partings(ink: Uint8Array, w: number, h: number, rows: number[], pen: number, size: number): Int32Array[] {
  const from = new Float32Array(w * h), to = new Float32Array(w * h), STEPS = [0, -1, 1, -2, 2], PRICE = [0, 0.1, 0.1, 0.3, 0.3], LONG = [1, 1.35, 1.35, 2.1, 2.1];
  const fill = (cost: Float32Array, y0: number, y1: number, by: number) => {
    for (let x = 0; x < w; x++) cost[y0 * w + x] = ink[y0 * w + x];
    for (let y = y0 + by; y !== y1 + by; y += by) for (let x = 0; x < w; x++) {
      const v = ink[y * w + x], up = (y - by) * w;
      let best = Infinity;
      for (let k = 0; k < 5; k++) {
        const u = x + STEPS[k];
        if (u < 0 || u >= w) continue;
        const c = cost[up + u] + PRICE[k] + v * LONG[k];
        if (c < best) best = c;
      }
      cost[y * w + x] = best;
    }
  };
  // Cheapest way down to each cell and cheapest way on from it; both together price a whole path through it.
  fill(from, 0, h - 1, 1);
  fill(to, h - 1, 0, -1);
  const price = new Float32Array(w), limit = 2.4 * pen + 1.5, rim = Math.max(2, size * 0.04), found: { cost: number; at: number; path: Int32Array }[] = [];
  const walk = (cost: Float32Array, path: Int32Array, row: number, end: number, by: number) => {
    for (let y = row, x = path[row]; y !== end; y += by) {
      const v = ink[y * w + x], next = (y + by) * w;
      let best = Infinity, at = x;
      for (let k = 0; k < 5; k++) {
        const u = x + STEPS[k];
        if (u < 0 || u >= w) continue;
        const c = cost[next + u] + PRICE[k] + v * LONG[k];
        if (c < best - 1e-4) [best, at] = [c, u];
      }
      path[y + by] = x = at;
    }
  };
  // Letters touch at the top, in the middle or at the foot, so the thinnest places are looked for at several heights.
  for (const row of rows) {
    for (let x = 0; x < w; x++) price[x] = from[row * w + x] + to[row * w + x] - ink[row * w + x];
    for (let x = 0; x < w; ) {
      let e = x;
      while (e + 1 < w && Math.abs(price[e + 1] - price[x]) < 0.3) e++;
      const before = x ? price[x - 1] : Infinity, after = e + 1 < w ? price[e + 1] : Infinity, m = (x + e) >> 1;
      if (price[x] <= limit && price[x] > 0.5 && before > price[x] && after > price[e] && m > rim && m < w - rim) {
        const path = new Int32Array(h);
        path[row] = m;
        walk(from, path, row, 0, -1);
        walk(to, path, row, h - 1, 1);
        // Where it goes through the ink is what tells one parting from another.
        let sum = 0, n = 0;
        for (let y = 0; y < h; y++) if (ink[y * w + path[y]]) sum += path[y], n++;
        found.push({ cost: price[m], at: n ? sum / n : m, path });
      }
      x = e + 1;
    }
  }
  const kept: typeof found = [];
  for (const f of found.sort((a, b) => a.cost - b.cost)) if (kept.every((k) => Math.abs(k.at - f.at) > size * 0.13)) kept.push(f);
  return kept.sort((a, b) => a.at - b.at).map((k) => k.path);
}
/** The way from left to right between two heights that crosses the least ink of a blob: where two lines of writing touch. Crossing ink costs more the farther it is from `best`, a height for each x, if there is one. */
function level(label: Int32Array, w: number, b: Blob, y0: number, y1: number, best: ((x: number) => number) | null, pull: number): Int32Array {
  const n = b.x1 - b.x0 + 1, m = y1 - y0 + 1, cost = new Float32Array(n * m), half = (m - 1) / 2;
  for (let x = 0; x < n; x++) for (let y = 0; y < m; y++) {
    const v = label[(y0 + y) * w + b.x0 + x] === b.id ? 1 : 0;
    let least = x ? cost[(x - 1) * m + y] : 0;
    if (x) for (const [d, p] of [[1, 0.1], [2, 0.3]]) least = Math.min(least, y >= d ? cost[(x - 1) * m + y - d] + p : Infinity, y + d < m ? cost[(x - 1) * m + y + d] + p : Infinity);
    cost[x * m + y] = least + (best && v ? 1 + pull * Math.abs(y0 + y - best(b.x0 + x)) : v) + 0.004 * Math.abs(y - half);
  }
  const path = new Int32Array(n);
  let y = 0;
  for (let k = 1; k < m; k++) if (cost[(n - 1) * m + k] < cost[(n - 1) * m + y]) y = k;
  for (let x = n - 1; x >= 0; x--) {
    path[x] = y0 + y;
    if (!x) break;
    let least = cost[(x - 1) * m + y], to = y;
    for (const [d, p] of [[1, 0.1], [2, 0.3]]) for (const u of [y - d, y + d]) if (u >= 0 && u < m && cost[(x - 1) * m + u] + p < least) [least, to] = [cost[(x - 1) * m + u] + p, u];
    y = to;
  }
  return path;
}

/** Cuts the writing into pieces and puts them in reading order. */
export function cutPieces(on: Map8, ink: MapF | null, size: number, pen: number, given?: LineShape[], full = 1, expect = 0): Pieces {
  const { w, h } = on, { label, list: all } = blobs(on);
  // Grain, dust and the last traces of printed lines are tiny or pale.
  const list = all.filter((b) => {
    if (b.size < Math.max(4, 0.3 * pen * pen)) return false;
    // What is left of a printed line, or the edge of the paper.
    if (b.x1 - b.x0 > 3.2 * size && b.y1 - b.y0 < 0.3 * size) return false;
    if (!ink) return true;
    let peak = 0;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (label[y * w + x] === b.id) peak = Math.max(peak, ink.d[y * w + x]);
    return peak > full * (b.size < 2 * pen * pen ? 0.5 : 0.38);
  });
  const lean = leanOf(on, list, label, size), lines = given ?? findLines(list, size, w, expect), map = new Int32Array(w * h);
  type Part = Omit<Piece, "id"> & { key: number; /** The mark it was cut from, and how far that reaches when the writing stands upright. */ mark: number; from: number; to: number };
  const parts: Part[] = [];
  let keys = 0, marks = 0;
  // Where lines are written so close that they touch, two letters joined across them are hardly taller than one with a long tail.
  const places = list.map((b) => {
    const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, tall = b.y1 - b.y0 + 1;
    let line = 0;
    lines.forEach((l, i) => Math.abs(l(x) - y) < Math.abs(lines[line](x) - y) && (line = i));
    return { b, x, tall, line, second: lines.findIndex((l, i) => i !== line && Math.abs(i - line) === 1 && tall > Math.min(size * 1.9, Math.abs(l(x) - lines[line](x)) + size * 0.6) && l(x) > b.y0 - size * 0.1 && l(x) < b.y1 + size * 0.1) };
  });
  /** Where the letters of a line begin or end near x, measured from its middle, when they all do at about the same height as capitals and digits do. */
  const edgeOf = (line: number, x: number, edge: "y0" | "y1") => {
    const all = places.filter((q) => q.line === line && q.second < 0 && q.tall > 0.6 * size).sort((q, r) => Math.abs(q.x - x) - Math.abs(r.x - x)).slice(0, 9).map((q) => q.b[edge] - lines[line](q.x)).sort((q, r) => q - r), n = all.length;
    return n > 4 && all[Math.floor(n * 0.75)] - all[Math.floor(n * 0.25)] < 0.3 * size ? all[n >> 1] : null;
  };
  // In rows of capitals or digits, a mark that begins where the upper row begins and ends where the lower row ends is two letters.
  for (const q of places) {
    if (q.second >= 0 || q.tall < 1.2 * size) continue;
    for (const up of [q.line - 1, q.line]) {
      if (up < 0 || up + 1 >= lines.length || q.second >= 0) continue;
      const top = edgeOf(up, q.x, "y0"), low = edgeOf(up + 1, q.x, "y1"), end = edgeOf(up, q.x, "y1");
      if (top === null || low === null || end === null || Math.abs(q.b.y0 - lines[up](q.x) - top) > 0.3 * size || Math.abs(q.b.y1 - lines[up + 1](q.x) - low) > 0.3 * size || q.tall < end - top + 0.4 * size) continue;
      q.second = up === q.line ? up + 1 : up;
    }
  }
  for (const { b, x, line, second } of places) {
    // Writing from two lines that touches is parted where the least ink joins them.
    if (second < 0) cut(b, line, null);
    else {
      const up = Math.min(line, second), low = Math.max(line, second), y0 = Math.max(b.y0, Math.round(lines[up](x) + size * 0.2)), y1 = Math.max(y0 + 2, Math.min(b.y1, Math.round(lines[low](x) - size * 0.2)));
      // A tail that runs into a letter below is one stroke with it; the letter begins where its neighbours begin.
      const top = edgeOf(low, x, "y0"), border = level(label, w, b, y0, y1, top === null ? null : (X) => lines[low](X) + top - pen / 2, 1 / size);
      cut(b, up, (X, Y) => Y <= border[X - b.x0]);
      cut(b, low, (X, Y) => Y > border[X - b.x0]);
    }
  }
  /** Parts one blob, or the share of it that belongs to one line, into pieces. */
  function cut(b: Blob, line: number, has: ((x: number, y: number) => boolean) | null) {
    const x = (b.x0 + b.x1) / 2, mid = lines.length ? lines[line](x) : (b.y0 + b.y1) / 2, slide = (Y: number) => Math.round(lean * (Y - mid));
    let c0 = Infinity, c1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const each = (go: (X: number, Y: number, c: number) => void) => {
      for (let Y = b.y0; Y <= b.y1; Y++) for (let X = b.x0, s = slide(Y); X <= b.x1; X++) if (label[Y * w + X] === b.id && (!has || has(X, Y))) go(X, Y, X + s);
    };
    each((_, Y, c) => {
      c0 = Math.min(c0, c), c1 = Math.max(c1, c), y0 = Math.min(y0, Y), y1 = Math.max(y1, Y);
    });
    if (c1 < c0) return;
    marks++;
    const columns = c1 - c0 + 1, rows = y1 - y0 + 1;
    let paths: Int32Array[] = [];
    if (columns > size * 0.36 && rows > 2) {
      const cells = new Uint8Array(columns * rows);
      each((_, Y, c) => (cells[(Y - y0) * columns + c - c0] = 1));
      const look = [...new Set(LOOK.map((k) => Math.round(mid - y0 + k * size)))].filter((r) => r > rows * 0.12 && r < rows * 0.88);
      paths = partings(cells, columns, rows, look.length ? look : [rows >> 1], pen, size);
    }
    // Pieces too small to matter go back to their neighbour.
    for (let again = true; again && paths.length; ) {
      const area = new Int32Array(paths.length + 1);
      each((_, Y, c) => area[paths.reduce((k, q) => k + (c - c0 > q[Y - y0] ? 1 : 0), 0)]++);
      const least = area.indexOf(Math.min(...area));
      again = area[least] < 0.7 * pen * pen;
      if (again) paths.splice(Math.min(paths.length - 1, least), 1);
    }
    const made: (Part | null)[] = Array(paths.length + 1).fill(null);
    each((X, Y, c) => {
      let k = 0;
      for (const q of paths) if (c - c0 > q[Y - y0]) k++;
      const p = (made[k] ??= { key: ++keys, line, x0: w, y0: h, x1: 0, y1: 0, size: 0, mid: 0, prev: 0, next: 0, mark: marks, from: c0, to: c1 });
      map[Y * w + X] = p.key;
      p.size++;
      p.mid += c;
      if (X < p.x0) p.x0 = X;
      if (X > p.x1) p.x1 = X;
      if (Y < p.y0) p.y0 = Y;
      if (Y > p.y1) p.y1 = Y;
    });
    made.forEach((p, k) => p && ((p.prev = made[k - 1]?.key ?? 0), (p.next = made[k + 1]?.key ?? 0)));
    for (const p of made) if (p) {
      p.mid = paths.length ? p.mid / p.size : (p.mid / p.size + (c0 + c1) / 2) / 2;
      parts.push(p);
    }
  }
  /** From left to right, but a mark that lies before another one comes first with all of its pieces, even where the two overlap. */
  function inOrder(row: Part[]): Part[] {
    const left = [...new Set(row.map((p) => p.mark))].map((m) => row.filter((p) => p.mark === m).sort((a, b) => a.mid - b.mid)), out: Part[] = [];
    while (left.length) {
      const free = left.filter(([a]) => !left.some(([b]) => b.from < a.from && b.to < a.to)), next = free.reduce((m, q) => (q[0].mid < m[0].mid ? q : m));
      out.push(next.shift()!);
      if (!next.length) left.splice(left.indexOf(next), 1);
    }
    return out;
  }
  // Reading order. A dot or accent goes right after the stroke it stands over, preferring a narrow one, as in i and j.
  const order: Part[] = [];
  for (let k = 0; k < Math.max(1, lines.length); k++) {
    const row = inOrder(parts.filter((p) => p.line === k));
    // The end of a stroke is no dot, however small the piece is.
    const small = (p: Part) => !p.prev && !p.next && p.y1 - p.y0 < size * 0.5 && p.x1 - p.x0 < size * 0.7, over: Part[][] = row.map(() => []), base: Part[] = [];
    row.forEach((p) => {
      if (!small(p)) return void base.push(p);
      let best = -1, least = size * 0.75;
      row.forEach((q, i) => {
        if (q === p || small(q) || p.y1 > q.y0 + size * 0.12) return;
        const gap = Math.abs(q.mid - p.mid) + 0.3 * (q.x1 - q.x0);
        if (gap < least) [least, best] = [gap, i];
      });
      if (best >= 0) over[best].push(p);
      else base.push(p);
    });
    for (const p of base) order.push(p, ...over[row.indexOf(p)]);
  }
  const rank = new Int32Array(keys + 1);
  order.forEach((p, i) => (rank[p.key] = i + 1));
  const out = order.map(({ key, mark: _, from: __, to: ___, ...p }): Piece => ({ ...p, id: rank[key], prev: rank[p.prev], next: rank[p.next] }));
  for (let i = 0; i < map.length; i++) if (map[i]) map[i] = rank[map[i]];
  return { map, w, h, list: out, lines: lines.length, lean, middles: lines };
}

/** Side of the small picture the letter reader looks at. */
export const CROP = 32;
/** Numbers per picture (its own ink and the ink around it, side by side for each spot), and measures that go with it. */
export const CELLS = CROP * CROP * 2, MEASURES = 4;
/**
 * Some pieces drawn into a small square, together with the writing around them, and four measures: height, width,
 * pen and how far the middle is above the middle of the line. Letters fill the square; dots and commas stay small, because
 * the pen never gets wider than 7 pixels. Seeing what is around tells the reader when a stroke goes on outside.
 */
export function crop(p: Pieces, ids: readonly number[], pen: number, size: number, line: LineShape | undefined, out: Float32Array, at = 0): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  const from = ids[0], to = ids[ids.length - 1], inARow = to - from + 1 === ids.length;
  for (const i of ids) {
    const q = p.list[i - 1];
    x0 = Math.min(x0, q.x0), y0 = Math.min(y0, q.y0), x1 = Math.max(x1, q.x1), y1 = Math.max(y1, q.y1);
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(26 / Math.max(w, h), 7 / pen), cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, half = CROP / 2 / k;
  // Nothing that large is a letter: a printed line with all that hangs on it. Every few pixels tell enough, and counting them all took minutes.
  const every = k > 1 / 12 ? 1 : Math.floor(1 / (6 * k)), wide = k * every;
  const X0 = Math.max(0, Math.floor(cx - half)), X1 = Math.min(p.w - 1, Math.ceil(cx + half) - 1), Y0 = Math.max(0, Math.floor(cy - half)), Y1 = Math.min(p.h - 1, Math.ceil(cy + half) - 1), n = Math.floor((X1 - X0) / every) + 1;
  out.fill(0, at, at + CELLS);
  const cols = new Int16Array(n), first = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = (X0 + i * every - cx) * k + CROP / 2;
    cols[i] = Math.floor(a);
    first[i] = Math.min(wide, Math.floor(a) + 1 - a);
  }
  for (let y = Y0; y <= Y1; y += every) {
    const a = (y - cy) * k + CROP / 2, end = a + wide;
    for (let r = Math.floor(a); r < end; r++) {
      const share = Math.min(end, r + 1) - Math.max(a, r);
      if (share <= 0 || r < 0 || r >= CROP) continue;
      for (let i = 0, m = y * p.w + X0; i < n; i++, m += every) {
        const v = p.map[m];
        if (!v) continue;
        const own = v >= from && v <= to && (inARow || ids.includes(v)) ? 0 : 1;
        let c = cols[i], part = first[i], left = wide;
        while (left > 1e-4) {
          if (c >= 0 && c < CROP) out[at + (r * CROP + c) * 2 + own] += part * share;
          left -= part;
          part = Math.min(1, left);
          c++;
        }
      }
    }
  }
  for (let i = at; i < at + CELLS; i++) if (out[i] > 1) out[i] = 1;
  return [h / size, w / size, pen / size, line ? Math.max(-2, Math.min(2, (line(cx) - cy) / size)) : 0];
}
