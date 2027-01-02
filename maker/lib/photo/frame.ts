import { clamp, median } from "../pen/geom";
import { findDots, removeDots } from "./dots";
import { blobs, bridge, findRules, flip, inkOf, removeRules, type Blob, type Mask } from "./ink";
import { findPaper, flatten, type Paper, wholePhoto } from "./paper";
import { apply, blur, extreme, inverse, luma, map8, mapF, percentile, shrink, times, warp, type AnyMap, type Map8, type MapF, type Mat } from "./raster";

/** The writing, straightened and brought to a known size, so that everything after it can use fixed measures. */
export type Frame = {
  /** Ink from 0 to about 1. The edge of a stroke is where it crosses `edge`, which follows how dark the pen is around there. */
  ink: MapF;
  edge: MapF;
  /** Ink or not. */
  on: Map8;
  /** Pixels: width of the pen, and usual height of a separate piece of writing. */
  pen: number;
  size: number;
  /** Usual darkness of the ink, and of the paper's grain. */
  full: number;
  noise: number;
  /** From this picture's pixels to the photo's. */
  toPhoto: Mat;
  /** The pen's width as it seemed at first, by which the edges were found. */
  pen0: number;
};

/** Height the usual piece of writing has in the frame. Enough to follow a pen edge to a small part of its width. */
const SIZE = 46;

/** First look, at low resolution: where is the paper, and how big, how dark and how tilted is the writing? */
export function firstLook(rgba: ArrayLike<number>, w: number, h: number) {
  let look = lookOn(findPaper(rgba, w, h), rgba, w, h);
  if (!look.rough) {
    // Nothing written on the sheet: then that was perhaps only the part of it that lies in the light.
    const all = lookAtAll(rgba, w, h);
    if (all.rough && all.rough.list.length > FEW) look = all;
  }
  // On a dark ground the writing may be light, as from a tablet at night or on a blackboard. Then hardly anything on the page is darker than the ground,
  // and what looks like dark writing are the gaps between light strokes. In a dim photo there are shadows, a table or ink.
  const some = sample(look), ground = median(some), share = (is: (v: number) => boolean) => some.filter(is).length / Math.max(1, some.length);
  // And light strokes never cover much of the page: what does is a sheet on a dark table.
  if (ground > 100 || share((v) => v < 0.75 * ground) > 0.02 || share((v) => v > 1.5 * ground) > 0.2) return look;
  const night = lookOn(wholePhoto(w, h), rgba, w, h, true);
  return night.rough && night.rough.list.length > FEW && depth(night) > 2 * depth(look) ? night : look;
}
type Look = ReturnType<typeof lookOn>;
/** The brightness of the sheet in some thousand places, where it is in the light. */
function sample({ low, k, onPaper, paper: { lit, step } }: Look): number[] {
  const some: number[] = [], every = Math.max(1, Math.floor(Math.sqrt((low.w * low.h) / 9000))), on = (x: number, y: number) => (lit ? lit.d[Math.min(lit.h - 1, Math.floor(y / step)) * lit.w + Math.min(lit.w - 1, Math.floor(x / step))] > 0 : onPaper(x, y, 0));
  for (let y = 0; y < low.h; y += every) for (let x = 0; x < low.w; x += every) if (on((x + 0.5) * k, (y + 0.5) * k)) some.push(low.d[y * low.w + x]);
  return some;
}
/** How much darker the writing is than the sheet as a whole. */
function depth(look: Look): number {
  const { low, rough } = look;
  if (!rough) return 0;
  return median(sample(look)) - median(rough.list.map((b) => {
    let sum = 0, n = 0;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (rough.label[y * low.w + x] === b.id) (sum += low.d[y * low.w + x]), n++;
    return sum / Math.max(1, n);
  }));
}
/** So few pieces are the rims of a sheet or things on a table, not writing. */
const FEW = 12;
/** The first look without looking for a sheet. */
export const lookAtAll = (rgba: ArrayLike<number>, w: number, h: number) => lookOn(wholePhoto(w, h), rgba, w, h);
export function lookOn(paper: Paper, rgba: ArrayLike<number>, w: number, h: number, night = false) {
  const light = luma(rgba, w, h);
  if (night) for (let i = 0; i < light.d.length; i++) light.d[i] = 255 - light.d[i];
  const k = Math.max(1, Math.round(Math.max(w, h) / 1400));
  const onPaper = (x: number, y: number, rim: number) => {
    const { inside: m, step } = paper;
    for (const [u, v] of [[0, 0], [-rim, 0], [rim, 0], [0, -rim], [0, rim]]) {
      const X = Math.floor((x + u) / step), Y = Math.floor((y + v) / step);
      if (X >= 0 && Y >= 0 && X < m.w && Y < m.h && !m.d[Y * m.w + X]) return false;
    }
    return x >= 0 && y >= 0 && x < w && y < h;
  };
  const rim = Math.max(w, h) * 0.006;
  const low = shrink(light, k), first = cleanInk(low, 8, mask(low.w, low.h, (x, y) => onPaper((x + 0.5) * k, (y + 0.5) * k, rim)));
  const plain = writing(first.ink, first.noise), followed = writing(first.ink, first.noise, true), high = (r: Rough) => usualHeight(r.list.map((b) => b.y1 - b.y0 + 1)), k2 = plain && followed ? high(followed) / high(plain) : 1;
  // `other`: the writing with faint strokes followed, where that gives it quite another size.
  return { paper, light, k, onPaper, rim, low, first, rough: plain ?? followed, other: k2 > 1.2 || k2 < 0.8 ? followed : null };
}

export type FirstLook = ReturnType<typeof firstLook>;

/** `look` saves the first look when it was taken before, `rough` is what in it counts as writing. */
export function makeFrame(rgba: ArrayLike<number>, w: number, h: number, look = firstLook(rgba, w, h), rough = look.rough): Frame | null {
  const { paper, light, k, onPaper, rim, low, first } = look;
  if (!rough) return null;
  // A dark table is not paper, even if the sheet's edges could not be found.
  const under = first.paper, cell = first.k * k, bright = rough.list.map((b) => under.d[Math.min(under.h - 1, Math.floor((b.y0 + b.y1) / 2 / first.k)) * under.w + Math.min(under.w - 1, Math.floor((b.x0 + b.x1) / 2 / first.k))]), dim = 0.24 * median(bright);
  const lit = (x: number, y: number) => {
    const X = Math.min(under.w - 1, Math.floor(x / cell)), Y = Math.min(under.h - 1, Math.floor(y / cell));
    return X < 0 || Y < 0 || under.d[Y * under.w + X] > dim;
  };
  const flat = paper.corners ? flatten(paper.corners, w, h).toPhoto : ([1, 0, 0, 0, 1, 0, 0, 0, 1] as Mat);
  const back = inverse(flat), points: [number, number][] = [];
  for (const b of rough.list) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (rough.label[y * low.w + x] === b.id && (x + y) % 2 === 0) points.push(apply(back, (x + 0.5) * k, (y + 0.5) * k));
  // How big the writing is on the flattened page.
  const heights = rough.list.map((b) => {
    const x = ((b.x0 + b.x1 + 1) / 2) * k, [, y0] = apply(back, x, b.y0 * k), [, y1] = apply(back, x, (b.y1 + 1) * k);
    return y1 - y0;
  });
  const size = usualHeight(heights), lean = tilt(points, size).angle;
  const cos = Math.cos(lean), sin = Math.sin(lean), turned = points.map(([x, y]) => [x * cos + y * sin, -x * sin + y * cos]);
  const xs = turned.map((p) => p[0]), ys = turned.map((p) => p[1]), pad = size * 1.2;
  const x0 = Math.min(...minMax(xs)) - pad, x1 = Math.max(...minMax(xs)) + pad, y0 = Math.min(...minMax(ys)) - pad, y1 = Math.max(...minMax(ys)) + pad;
  // A very full page is read a little smaller, so that a phone can hold it.
  const scale = Math.min(SIZE / size, Math.sqrt(9e6 / ((x1 - x0) * (y1 - y0)))), W = Math.round((x1 - x0) * scale), H = Math.round((y1 - y0) * scale);
  if (W < 20 || H < 20) return null;
  // Frame pixel -> page -> photo.
  const toPage: Mat = [cos / scale, -sin / scale, x0 * cos - y0 * sin, sin / scale, cos / scale, x0 * sin + y0 * cos, 0, 0, 1], toPhoto = times(flat, toPage);

  // Second look, straight and at full detail.
  const [ax, ay] = apply(toPhoto, W / 2, H / 2), [bx, by] = apply(toPhoto, W / 2 + 1, H / 2), zoom = 1 / Math.hypot(bx - ax, by - ay);
  const pen0 = rough.pen * k * zoom, straight = warp(light, toPhoto, W, H);
  const { ink, noise } = cleanInk(straight, Math.max(6, Math.ceil(pen0 * 1.3 + 2)), mask(W, H, (x, y) => {
    const [u, v] = apply(toPhoto, x, y);
    return onPaper(u, v, rim) && lit(u, v) && lit(u - rim, v) && lit(u + rim, v) && lit(u, v - rim) && lit(u, v + rim);
  }), zoom);
  const grid = findDots(ink, noise, size * scale);
  if (grid) removeDots(ink, grid, size * scale);
  return { ink, ...strokesOf(ink, noise, pen0), size: size * scale, noise, toPhoto, pen0 };
}
/** The same page without going on along faint strokes. Between the lines of an old letter, those are often ink that shows through from the back. */
export const plainer = (f: Frame): Frame => ({ ...f, ...strokesOf(f.ink, f.noise, f.pen0, 1) });

/** How much fainter than the limit for the whole page a stroke may get where it goes on from a clear one. 0.75 and 0.45 did a little worse on 70 pencil photos, not following at all much worse. */
const FAINT = 0.6;

/** Decides which pixels are ink. The edge of a stroke is halfway between the paper and the ink next to it, whether the pen is black or faint there. */
export function strokesOf(ink: MapF, noise: number, pen0: number, faint = FAINT): { edge: MapF; on: Map8; pen: number; full: number } {
  const { w, h } = ink, full = darkness(ink, noise), near = blur(extreme(blur(ink, 0.8), Math.max(2, Math.round(pen0 * 0.7)), true), pen0 * 0.5);
  const edge = mapF(w, h), on = map8(w, h), least = Math.max(5 * noise, 0.27 * full), most = 0.6 * full;
  for (let i = 0; i < edge.d.length; i++) {
    edge.d[i] = clamp(near.d[i] * 0.5, least, most);
    on.d[i] = ink.d[i] > edge.d[i] ? 1 : 0;
  }
  if (faint < 1) follow(on, ink, edge, (i) => clamp(near.d[i] * 0.5, faint * least, most));
  const pen = penOf(on);
  bridge(on, ink, (i) => edge.d[i], pen);
  return { edge, on, pen, full };
}

/** Goes on along a stroke where it is fainter than the limit for the whole page: there too the edge is halfway to its own darkness, so it gets no wider. */
function follow(on: Map8, ink: MapF, edge: MapF, limit: (i: number) => number) {
  const { w, h, d } = on, more: number[] = [];
  for (let i = 0; i < d.length; i++) if (d[i]) more.push(i);
  for (let q = 0; q < more.length; q++) {
    const i = more[q], x = i % w;
    for (let v = -w; v <= w; v += w) for (let u = x ? -1 : 0; u <= (x < w - 1 ? 1 : 0); u++) {
      const j = i + v + u;
      if (j < 0 || j >= w * h || d[j]) continue;
      const t = limit(j);
      if (ink.d[j] > t) (d[j] = 1), (edge.d[j] = t), more.push(j);
    }
  }
}

const minMax = (v: number[]) => v.reduce((m, x) => [Math.min(m[0], x), Math.max(m[1], x)], [Infinity, -Infinity]);

/** Looks once per block of 6 by 6 pixels which parts of a picture lie on the sheet. */
function mask(w: number, h: number, inside: (x: number, y: number) => boolean, step = 6): Mask {
  const on = map8(Math.ceil(w / step), Math.ceil(h / step));
  for (let y = 0, i = 0; y < on.h; y++) for (let x = 0; x < on.w; x++, i++) on.d[i] = inside((x + 0.5) * step, (y + 0.5) * step) ? 1 : 0;
  return { on, step };
}

/** Ink with shadows and printed lines taken out. A small photo that was enlarged `zoom` times has thick lines. */
function cleanInk(light: AnyMap, reach: number, inside: Mask, zoom = 1): { ink: MapF; noise: number; paper: MapF; k: number } {
  const { ink, ...more } = inkOf(light, reach, inside), { noise } = more, thick = Math.max(9, Math.min(18, 4.5 * zoom)), across = findRules(ink, noise, thick);
  removeRules(ink, across);
  // Upright lines are only looked for as a set, as on squared paper, or as a margin; a lone short one may be handwriting.
  const side = flip(ink), upright = findRules(side, noise, thick);
  if (!upright.length) return { ink, ...more };
  removeRules(side, upright);
  return { ink: flip(side), ...more };
}

/** How dark this pen is: the usual strength of the pieces that clearly stand out. */
function darkness(ink: MapF, noise: number): number {
  const least = Math.max(0.1, 7 * noise), every = Math.max(1, Math.floor(ink.d.length / 500000)), strong: number[] = [];
  for (let i = 0; i < ink.d.length; i += every) if (ink.d[i] > least) strong.push(ink.d[i]);
  if (!strong.length) return 0.3;
  // The core of a stroke is darker than its rim, and leftovers of printed lines are lighter than both.
  return Math.max(least * 1.5, percentile(strong, 0.85));
}

type Rough = { label: Int32Array; list: Blob[]; pen: number };
/** The pieces that are writing. With `follow` a faint stroke goes on where it is a little fainter still: right for a pencil that breaks up in the grain, but it joins letters that nearly touch. */
function writing(ink: MapF, noise: number, follow = false): Rough | null {
  const on = map8(ink.w, ink.h), t = Math.max(6 * noise, 0.42 * darkness(ink, noise)), more: number[] = [];
  for (let i = 0; i < on.d.length; i++) if (ink.d[i] > t) (on.d[i] = 1), more.push(i);
  if (follow) for (let q = 0; q < more.length; q++) {
    const i = more[q], x = i % ink.w;
    for (let v = -1; v <= 1; v++) for (let u = x ? -1 : 0; u <= (x < ink.w - 1 ? 1 : 0); u++) {
      const j = i + v * ink.w + u;
      if (j >= 0 && j < on.d.length && !on.d[j] && ink.d[j] > 0.6 * t) (on.d[j] = 1), more.push(j);
    }
  }
  // Pencil lines, and strokes that crossed a printed line, come in crumbs. Close the small gaps, or the writing looks far too small.
  const pen = penOf(on), gap = 2;
  for (let x = 0; x < on.w; x++) for (let y = 0, last = -99; y < on.h; y++) {
    if (!on.d[y * on.w + x]) continue;
    if (y - last > 1 && y - last <= gap + 1) for (let v = last + 1; v < y; v++) on.d[v * on.w + x] = 1;
    last = y;
  }
  const { label, list } = blobs(on), real = list.filter((b) => {
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    return b.size > 6 && Math.max(w, h) >= 5 && w < ink.w * 0.6 && h < ink.h * 0.35 && !(w > 14 * pen && h < 2.2 * pen && w > ink.w * 0.08);
  });
  // Writing keeps company: join pieces that lie close together and keep the large groups.
  const usual = usualHeight(real.map((b) => b.y1 - b.y0 + 1)), group = real.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  const order = real.map((_, i) => i).sort((i, j) => real[i].x0 - real[j].x0);
  order.forEach((i, n) => {
    for (let m = n + 1; m < order.length && real[order[m]].x0 < real[i].x1 + usual * 5; m++) {
      const a = real[i], b = real[order[m]];
      if (Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1) < usual * 2.6) group[root(order[m])] = root(i);
    }
  });
  const mass = new Map<number, number>(), weight = (b: Blob) => (b.y1 - b.y0 > usual * 0.45 && b.y1 - b.y0 < usual * 6 ? Math.min(6, 1 + (b.x1 - b.x0) / usual) : 0);
  real.forEach((b, i) => mass.set(root(i), (mass.get(root(i)) ?? 0) + weight(b)));
  const most = Math.max(...mass.values()), kept = real.filter((b, i) => mass.get(root(i))! >= Math.max(3, most * 0.12) && b.y1 - b.y0 < usual * 6);
  return kept.length >= 3 ? { label, list: kept, pen } : null;
}

/** Usual height of letters among pieces that also include dots, commas and joined words. */
export function usualHeight(heights: number[]): number {
  if (!heights.length) return 1;
  const s = heights.slice().sort((a, b) => a - b), tall = s[Math.floor(s.length * 0.85)], letters = s.filter((v) => v > tall * 0.3);
  return Math.max(4, letters[letters.length >> 1]);
}

/** Width of the pen: for each ink pixel the shorter of its runs across and down, the middle value of all. */
export function penOf(on: Map8): number {
  const { w, h, d } = on, down = new Uint16Array(w * h), all: number[] = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < h; ) {
    if (!d[y * w + x]) {
      y++;
      continue;
    }
    let e = y;
    while (e < h && d[e * w + x]) e++;
    for (let v = y; v < e; v++) down[v * w + x] = e - y;
    y = e;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; ) {
    if (!d[y * w + x]) {
      x++;
      continue;
    }
    let e = x;
    while (e < w && d[y * w + e]) e++;
    for (let u = x; u < e; u += 2) all.push(Math.min(e - x, down[y * w + u]));
    x = e;
  }
  // Slanted parts of a stroke read a little wide, hence the factor.
  return all.length ? Math.max(1, percentile(all, 0.5) * 0.9) : 1;
}

/** The angle of the lines of writing: the one at which rows of ink and empty rows stand out most, and how much they do. Radians. */
export function tilt(points: [number, number][], size: number): { angle: number; energy: number } {
  const every = Math.max(1, Math.floor(points.length / 9000)), p = points.filter((_, i) => i % every === 0), bin = size / 5;
  const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length;
  const far = Math.ceil(p.reduce((m, q) => Math.max(m, Math.hypot(q[0] - cx, q[1] - cy)), 0) / bin) + 1, rows = new Float64Array(2 * far + 2);
  const energy = (a: number) => {
    const c = Math.cos(a), s = Math.sin(a);
    rows.fill(0);
    for (const [x, y] of p) {
      const v = ((y - cy) * c - (x - cx) * s) / bin + far, i = Math.floor(v), f = v - i;
      rows[i] += 1 - f;
      rows[i + 1] += f;
    }
    return rows.reduce((e, v) => e + v * v, 0);
  };
  let best = 0, most = -1;
  for (const [range, step] of [[0.36, 0.02], [0.02, 0.005], [0.005, 0.00125]]) {
    const from = best;
    for (let a = from - range; a <= from + range + 1e-9; a += step) {
      const e = energy(a) * (1 - 0.15 * Math.min(1, Math.abs(a) / 0.5));
      if (e > most) [most, best] = [e, a];
    }
  }
  return { angle: best, energy: most };
}
