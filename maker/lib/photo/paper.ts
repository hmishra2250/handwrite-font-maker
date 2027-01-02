import { clamp, median } from "../pen/geom";
import { extreme, fourPoints, mapF, type Map8, type MapF, type Mat } from "./raster";

/**
 * Where the sheet lies in the photo. `inside` is a small picture, 1 on the sheet, `step` photo pixels per cell.
 * `corners` (top left, top right, bottom right, bottom left) only when all four edges are really in the picture.
 */
export type Paper = {
  inside: Map8; step: number; corners?: [number, number][];
  /** The part in the best light, before anything in the shade was added. How bright the sheet is shows there. */
  lit?: Map8;
  /** Worth a look when something is missing: the sheet with all around it that could be its shaded part, or a smaller sheet that lies on this one. */
  wider?: Paper; inner?: Paper;
};

/** Finds the sheet: the big, bright, evenly lit area with straight sides. Falls back on the whole picture. */
export function findPaper(rgba: ArrayLike<number>, w: number, h: number): Paper {
  const step = Math.max(1, Math.round(Math.max(w, h) / 300)), [r, g, b] = [0, 1, 2].map((c) => channel(rgba, w, h, c, step));
  // Take the writing away: highest value nearby, then lowest, leaves only what is wider than a pen line.
  const flat = [r, g, b].map((m) => extreme(extreme(m, 2, true), 2, false)), n = r.w * r.h;
  const light = mapF(r.w, r.h);
  for (let i = 0; i < n; i++) light.d[i] = 0.3 * flat[0].d[i] + 0.59 * flat[1].d[i] + 0.11 * flat[2].d[i];

  type Found = { score: number; size: number; inside: Map8; corners?: [number, number][] };
  let best: Found | null = null;
  const whole: Found[] = [];
  // The sheet and the table differ by an unknown amount, so try several and keep the area that looks most like a sheet:
  // four real edges first, then one that is clearly lighter than what lies around it.
  for (const jump of [1.5, 2.5, 4, 6, 9, 13]) {
    const { label, top } = areas(flat, jump), big = top.filter((t) => t.size > n * 0.03);
    // A hard shadow can cut a sheet in two, and across its middle even in three, so two or three areas together count as well.
    const pairs = big.flatMap((t, i) => big.slice(i + 1).map((u) => [t, u])), sets = [...big.map((t) => [t]), ...pairs, ...pairs.flatMap(([t, u]) => big.slice(big.indexOf(u) + 1).map((v) => [t, u, v]))];
    for (const set of sets) {
      if (set.reduce((sum, t) => sum + t.size, 0) < n * 0.1) continue;
      const inside = fillHoles(label, set.map((t) => t.id), r.w, r.h), size = inside.d.reduce((sum, v) => sum + v, 0), quad = fourSides(inside, set.length > 1);
      if (set.length > 1 && !quad?.whole) continue;
      const score = (quad?.whole ? 2 : 0) + lighterThanAround(inside, light) + 0.5 * (quad?.fit ?? 0) + 0.5 * (size / n) - 0.1 * set.length;
      const found: Found = { score, size, inside, corners: quad?.whole ? quad.corners : undefined };
      if (found.corners) whole.push(found);
      if (!best || score > best.score) best = found;
    }
  }
  if (!best) return wholePhoto(w, h);
  const asPaper = (f: { inside: Map8; corners?: [number, number][] }): Paper => ({ inside: straighten(f.inside), step, corners: f.corners?.map(([x, y]): [number, number] => [(x + 0.5) * step, (y + 0.5) * step]) });
  const first = best, more = withShade(flat, first.inside), lit = straighten(first.inside), within = ({ inside: { d } }: Found) => d.reduce((sum, v, i) => sum + (v && first.inside.d[i]), 0);
  // A sheet on a laptop or a book: the larger thing has four straight edges as well.
  const inner = whole.filter((f) => f !== first && f.size < 0.8 * first.size && within(f) > 0.95 * f.size).sort((a, b) => b.score - a.score)[0];
  // Four edges prove that the part in the shade belongs to the sheet. Without them it may be a grey table with all that lies on it,
  // so it only counts for something small, which is more likely a picture or a patch of light than the sheet.
  const grown = more.inside !== first.inside, sheet = grown && (more.corners || (!first.corners && first.size < SMALL * n)) ? more : first;
  return { ...asPaper(sheet), lit, ...(grown && sheet === first && !first.corners ? { wider: { ...asPaper(more), lit } } : {}), ...(inner ? { inner: asPaper(inner) } : {}) };
}
/** Below this share of the photo an area without four edges is not taken for the sheet if it can be part of something larger. */
const SMALL = 0.2;

/**
 * The sheet with the part that lies in the shade, or that lies in the light when the shaded part was found. Its rim can be
 * as straight as the edge of a sheet. But a shadow darkens all three colours alike, and seldom to less than a third, while
 * a table has another colour or is darker still. `corners` if the whole then has the four edges of a sheet.
 */
function withShade(rgb: MapF[], part: Map8): { inside: Map8; corners?: [number, number][] } {
  const { w, h, d } = part, own = rgb.map((m) => median(Array.from(m.d.filter((_, i) => d[i])))), size = d.reduce((sum, v) => sum + v, 0), tint = (i: number, a: number, b: number) => Math.abs(Math.log(((rgb[a].d[i] + 1) * (own[b] + 1)) / ((rgb[b].d[i] + 1) * (own[a] + 1))));
  let most: { inside: Map8; corners?: [number, number][] } = { inside: part };
  for (const dark of [0.7, 0.55, 0.42, 0.3]) {
    const like = (i: number) => d[i] || (rgb[1].d[i] > dark * own[1] && rgb[1].d[i] < own[1] / dark && tint(i, 0, 1) < 0.2 && tint(i, 2, 1) < 0.2), label = new Int32Array(w * h).fill(-1), stack = [d.indexOf(1)];
    label[stack[0]] = 0;
    while (stack.length) {
      const i = stack.pop()!, x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && label[j] < 0 && like(j)) (label[j] = 0), stack.push(j);
    }
    const inside = fillHoles(label, [0], w, h), quad = fourSides(inside, true), grown = inside.d.reduce((sum, v) => sum + v, 0) / size;
    // Only a real gain counts, not a rim or a strip of the table.
    if (grown < 1.1) continue;
    if (quad?.whole) most = { inside, corners: quad.corners };
    else if (!most.corners) most = { inside };
  }
  return most;
}

/** No sheet known: everything in the photo counts. */
export function wholePhoto(w: number, h: number): Paper {
  const step = Math.max(1, Math.round(Math.max(w, h) / 300)), W = Math.floor(w / step), H = Math.floor(h / step);
  return { inside: { w: W, h: H, d: new Uint8Array(W * H).fill(1) }, step };
}

/** A sheet has no bays: fills everything between the outermost points, where a shadow had bitten a piece out. */
function straighten({ w, h, d }: Map8): Map8 {
  const edge: [number, number][] = [];
  for (let y = 0; y < h; y++) {
    const first = d.indexOf(1, y * w), last = d.lastIndexOf(1, y * w + w - 1);
    if (first >= 0 && first < y * w + w) edge.push([first - y * w, y], [last - y * w, y]);
  }
  const hull = convexHull(edge), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let x0 = Infinity, x1 = -Infinity;
    hull.forEach(([ax, ay], i) => {
      const [bx, by] = hull[(i + 1) % hull.length];
      if (Math.min(ay, by) > y || Math.max(ay, by) < y) return;
      for (const x of ay === by ? [ax, bx] : [ax + ((bx - ax) * (y - ay)) / (by - ay)]) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x));
    });
    if (x0 <= x1) out.fill(1, y * w + Math.round(x0), y * w + Math.round(x1) + 1);
  }
  return { w, h, d: out };
}

/** How much lighter the area is than what lies just outside it, 0 to 1. Where it meets the edge of the photo counts as 0. */
function lighterThanAround(m: Map8, light: MapF): number {
  const { w, h, d } = m, reach = 4;
  let sum = 0, count = 0;
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    if (!d[y * w + x]) continue;
    for (const [u, v] of [[reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
      const X = x + u, Y = y + v;
      const seen = X >= 0 && Y >= 0 && X < w && Y < h;
      if (seen && (d[Y * w + X] || d[(y + v / 4) * w + x + u / 4])) continue;
      if (seen) sum += Math.max(-1, Math.min(1, (light.d[y * w + x] - light.d[Y * w + X]) / 60));
      count++;
    }
  }
  return count < 12 ? 0 : sum / count;
}

function channel(rgba: ArrayLike<number>, w: number, h: number, c: number, step: number): MapF {
  const W = Math.floor(w / step), H = Math.floor(h / step), out = mapF(W, H), every = Math.max(1, step >> 2);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, k = 0;
    for (let v = 0; v < step; v += every) for (let u = 0; u < step; u += every, k++) s += rgba[((y * step + v) * w + x * step + u) * 4 + c];
    out.d[y * W + x] = s / k;
  }
  return out;
}

/** Splits a picture into areas inside which neighbouring pixels differ by less than `jump`. */
function areas(rgb: MapF[], jump: number): { label: Int32Array; top: { id: number; size: number }[] } {
  const { w, h } = rgb[0], label = new Int32Array(w * h).fill(-1), sizes: number[] = [], stack: number[] = [];
  const near = (i: number, j: number) => Math.abs(rgb[0].d[i] - rgb[0].d[j]) < jump && Math.abs(rgb[1].d[i] - rgb[1].d[j]) < jump && Math.abs(rgb[2].d[i] - rgb[2].d[j]) < jump;
  for (let start = 0; start < label.length; start++) {
    if (label[start] >= 0) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0;
      size++;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j < 0 || label[j] >= 0 || !near(i, j)) continue;
        label[j] = id;
        stack.push(j);
      }
    }
    sizes.push(size);
  }
  return { label, top: sizes.map((size, id) => ({ id, size })).sort((a, b) => b.size - a.size).slice(0, 4) };
}

/** The areas with everything they enclose. */
function fillHoles(label: Int32Array, ids: number[], w: number, h: number): Map8 {
  const d = new Uint8Array(w * h).fill(1), stack: number[] = [];
  const visit = (i: number) => {
    if (d[i] && !ids.includes(label[i])) {
      d[i] = 0;
      stack.push(i);
    }
  };
  for (let x = 0; x < w; x++) visit(x), visit((h - 1) * w + x);
  for (let y = 0; y < h; y++) visit(y * w), visit(y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!, x = i % w;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < (h - 1) * w) visit(i + w);
  }
  return { w, h, d };
}

/**
 * Four straight sides around an area, if it has them. `fit` is how much of the four-sided shape the area covers.
 * `whole` is false when a side is really the edge of the photo, because then the true corner was not seen. Two `parts` may
 * lack a strip between them: the soft edge of the shadow that parts them.
 */
function fourSides(m: Map8, parts = false): { corners: [number, number][]; fit: number; whole: boolean } | null {
  const { w, h, d } = m, edge: [number, number][] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (d[y * w + x] && (x === 0 || y === 0 || x === w - 1 || y === h - 1 || !d[y * w + x - 1] || !d[y * w + x + 1] || !d[(y - 1) * w + x] || !d[(y + 1) * w + x])) edge.push([x, y]);
  }
  const hull = convexHull(edge);
  if (hull.length < 4) return null;
  // Drop the least important corner until four are left.
  const q = hull.slice();
  while (q.length > 4) {
    let least = Infinity, at = 0;
    for (let i = 0; i < q.length; i++) {
      const loss = Math.abs(cross(q[(i + q.length - 1) % q.length], q[i], q[(i + 1) % q.length]));
      if (loss < least) [least, at] = [loss, i];
    }
    q.splice(at, 1);
  }
  // Refit each side to the edge pixels along its middle, then meet the sides again.
  const sides = q.map((a, i) => fitSide(edge, a, q[(i + 1) % 4]));
  if (sides.some((s) => !s)) return null;
  const corners = sides.map((s, i): [number, number] => {
    const p = sides[(i + 3) % 4]!, det = p.a * s!.b - s!.a * p.b;
    return [(p.c * s!.b - s!.c * p.b) / det, (p.a * s!.c - s!.a * p.c) / det];
  });
  const size = Math.abs(cross(corners[0], corners[1], corners[2]) + cross(corners[0], corners[2], corners[3])) / 2, covered = d.reduce((s, v) => s + v, 0);
  if (!Number.isFinite(size) || size < 16) return null;
  const fit = Math.min(size, covered) / Math.max(size, covered);
  // A side is the photo's edge when both of its ends are there. On something small one end is enough: that is more likely a picture or a label than the sheet.
  const near = ([x, y]: [number, number]) => [x < 1.5, y < 1.5, x > w - 2.5, y > h - 2.5], onBorder = (i: number) => near(corners[i]).some((v, k) => (covered < 0.3 * w * h ? v || near(corners[(i + 1) % 4])[k] : v && near(corners[(i + 1) % 4])[k]));
  const out = corners.some(([x, y]) => x < -0.04 * w || y < -0.04 * h || x > 1.04 * w || y > 1.04 * h);
  // A sheet seen from above keeps corners near 90 degrees and is never very long and thin.
  const turned = corners.map((c, i) => {
    const a = corners[(i + 3) % 4], b = corners[(i + 1) % 4], u = [a[0] - c[0], a[1] - c[1]], v = [b[0] - c[0], b[1] - c[1]];
    return Math.abs(u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
  });
  const len = corners.map((c, i) => Math.hypot(c[0] - corners[(i + 1) % 4][0], c[1] - corners[(i + 1) % 4][1])), long = (len[0] + len[2]) / (len[1] + len[3]);
  const likeASheet = Math.max(...turned) < 0.38 && long > 0.55 && long < 1.8;
  return { corners: startTopLeft(corners), fit, whole: fit > (parts ? 0.9 : 0.96) && likeASheet && !out && !sides.some((_, i) => onBorder(i)) && sides.every((s) => s!.miss < 1.5 && s!.seen > (parts ? 0.75 : 0.85)) };
}

const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function convexHull(points: [number, number][]): [number, number][] {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: [number, number][]) => {
    const out: [number, number][] = [];
    for (const q of list) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

type Side = { a: number; b: number; c: number; miss: number; seen: number };
/**
 * The straight line a·x + b·y = c through the edge pixels near the middle 80% of a side, ignoring strays. `seen` is how
 * much of that stretch has an edge right on the line: all of it for paper, only parts for the rim of a shadow.
 */
function fitSide(edge: [number, number][], p: number[], q: number[]): Side | null {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]), cells = 0.8 * Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]));
  let a = (q[1] - p[1]) / len, b = -(q[0] - p[0]) / len, c = a * p[0] + b * p[1], miss = 0, seen = 0;
  for (const reach of [0.03 * len + 2, 2.5, 1.5]) {
    const near = edge.filter(([x, y]) => {
      const along = ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / (len * len);
      return along > 0.1 && along < 0.9 && Math.abs(a * x + b * y - c) < reach;
    });
    if (near.length < 8) return miss ? { a, b, c, miss, seen: 0 } : null;
    const mx = near.reduce((s, v) => s + v[0], 0) / near.length, my = near.reduce((s, v) => s + v[1], 0) / near.length;
    let xx = 0, xy = 0, yy = 0;
    for (const [x, y] of near) xx += (x - mx) ** 2, xy += (x - mx) * (y - my), yy += (y - my) ** 2;
    const angle = 0.5 * Math.atan2(2 * xy, xx - yy);
    [a, b] = [-Math.sin(angle), Math.cos(angle)];
    c = a * mx + b * my;
    miss = Math.sqrt(near.reduce((s, [x, y]) => s + (a * x + b * y - c) ** 2, 0) / near.length);
    seen = new Set(near.map(([x, y]) => (Math.abs(q[0] - p[0]) > Math.abs(q[1] - p[1]) ? x : y))).size / cells;
  }
  return { a, b, c, miss, seen };
}

/** Clockwise from the corner nearest the top left. */
function startTopLeft(c: [number, number][]): [number, number][] {
  const turn = cross(c[0], c[1], c[2]) > 0 ? c : c.slice().reverse();
  const first = turn.reduce((k, p, i) => (p[0] + p[1] < turn[k][0] + turn[k][1] ? i : k), 0);
  return [0, 1, 2, 3].map((i) => turn[(first + i) % 4]);
}

/**
 * From a page flattened to `w` by `h` units (its long side is 1000) back to the photo. The page's true proportions
 * follow from how the camera sees its corners (Zhang and He, "Whiteboard scanning", 2006); common paper sizes win when close.
 */
export function flatten(corners: [number, number][], photoW: number, photoH: number): { toPhoto: Mat; w: number; h: number } {
  const u0 = photoW / 2, v0 = photoH / 2, [m1, m2, m4, m3] = corners.map(([x, y]) => [x - u0, y - v0, 1]);
  const det = (a: number[], b: number[], c: number[]) => a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  const k2 = det(m1, m4, m3) / det(m2, m4, m3), k3 = det(m1, m4, m2) / det(m3, m4, m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
  const side = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let ratio = (side(corners[0], corners[1]) + side(corners[3], corners[2])) / (side(corners[0], corners[3]) + side(corners[1], corners[2]));
  const f2 = Math.abs(n2[2] * n3[2]) > 1e-7 ? -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]) : 0, long = Math.max(photoW, photoH);
  // Seen almost straight on, the focal length cannot be told from the corners; phones are close to 0.8 to 1.6 times the long side.
  const f = f2 > (0.6 * long) ** 2 && f2 < (2.2 * long) ** 2 ? Math.sqrt(f2) : 0.95 * long;
  const size = (n: number[]) => (n[0] ** 2 + n[1] ** 2) / (f * f) + n[2] ** 2, exact = Math.sqrt(size(n2) / size(n3));
  if (Number.isFinite(exact) && Math.abs(Math.log(exact / ratio)) < 0.35) ratio = exact;
  const tall = ratio < 1 ? 1 / ratio : ratio, known = [Math.SQRT2, 11 / 8.5, 14 / 8.5, 1.5, 4 / 3].find((k) => Math.abs(k / tall - 1) < 0.03);
  const r = clamp(known ?? tall, 1, 4), [w, h] = ratio < 1 ? [1000 / r, 1000] : [1000, 1000 / r];
  return { toPhoto: fourPoints([[0, 0], [w, 0], [w, h], [0, h]], corners), w, h };
}
