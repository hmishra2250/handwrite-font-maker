import { blobs } from "../photo/ink";
import { extreme, fourPoints, map8, mapF, sample, shrink, solve, type Map8, type MapF, type Mat } from "../photo/raster";
import type { Vec } from "../types";
import { MARK, MARKS } from "./layout";

/** A corner mark seen in a photo: its middle and the area inside its ring, in photo pixels. */
export type Seen = { x: number; y: number; area: number };
const RAYS = 24;

/** Finds round marks: a dark dot with a pale band and a dark ring around it, also when seen at an angle or half in shadow. */
export function findMarks(rgba: ArrayLike<number>, w: number, h: number): Seen[] {
  const n = Math.max(1, Math.round(Math.max(w, h) / 1200)), small = shrunk(rgba, w, h, n), found: Seen[] = [];
  // The bare paper around each place: brightest nearby, then darkest of that. It follows the light and the rim of a shadow.
  const paper = extreme(extreme(shrink(small, 4), 3, true), 3, false), dark = (x: number, y: number) => 1 - sample(small, x, y) / Math.max(1, sample(paper, x / 4 - 0.375, y / 4 - 0.375));
  // A sharp photo needs a high level to keep dot and ring apart, a blurred one a low level to see them at all.
  for (const level of [0.45, 0.28]) {
    const on = darker(small, paper, level);
    for (const b of blobs(on).list) {
      const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
      if (Math.min(bw, bh) < 3 || Math.max(bw, bh) > 30 || Math.max(bw, bh) > 2.3 * Math.min(bw, bh) || b.size < 0.6 * bw * bh) continue;
      const x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2, r = Math.sqrt(b.size / Math.PI);
      if (found.some((m) => Math.hypot(m.x - x, m.y - y) < bw)) continue;
      const mark = ringAround(dark, small, x, y, r);
      if (mark) found.push(mark);
    }
    if (found.length > 3) break;
  }
  return found.map((m) => ({ x: (m.x + 0.5) * n - 0.5, y: (m.y + 0.5) * n - 0.5, area: m.area * n * n }));
}

/** The green part of the picture, `n` times smaller: black marks look the same in every colour. One row in `n` will do. */
function shrunk(rgba: ArrayLike<number>, w: number, h: number, n: number): MapF {
  const out = mapF(Math.floor(w / n), Math.floor(h / n)), d = out.d;
  for (let y = 0, o = 0; y < out.h; y++) for (let x = 0, i = (y * n + (n >> 1)) * w * 4 + 1; x < out.w; x++, o++) {
    let sum = 0;
    for (let u = 0; u < n; u++, i += 4) sum += rgba[i];
    d[o] = sum / n;
  }
  return out;
}

/** Yes or no for each pixel: is it darker than the paper around it by more than `level`? `paper` is four times smaller. */
function darker(m: MapF, paper: MapF, level: number): Map8 {
  const on = map8(m.w, m.h), { d: p, w: pw } = paper, k = 1 - level;
  for (let y = 0, i = 0; y < m.h; y++) {
    const Y = Math.min(paper.h - 1.001, Math.max(0, y / 4 - 0.375)), y0 = Y | 0, f = Y - y0, row = y0 * pw;
    for (let x = 0; x < m.w; x++, i++) {
      const j = row + Math.min(pw - 1, x >> 2);
      if (m.d[i] < k * (p[j] + (p[j + pw] - p[j]) * f)) on.d[i] = 1;
    }
  }
  return on;
}

/**
 * Looks out from a dark spot in all directions for the pale band and the ring. The bands are equally wide, so the edges
 * are at 1.4, 2.7 and 4 mm; blur moves them a little. The edge of the photo may cut off up to half of the mark.
 */
function ringAround(dark: (x: number, y: number) => number, { w, h }: MapF, x: number, y: number, r: number): Seen | null {
  const level = 0.5 * dark(x, y), rim: Vec[] = [], inner: Vec[] = [];
  let misses = 0, cut = 0;
  for (let k = 0; k < RAYS; k++) {
    const u = Math.cos((k / RAYS) * 2 * Math.PI), v = Math.sin((k / RAYS) * 2 * Math.PI), edges: number[] = [];
    let last = dark(x, y), out = false;
    for (let d = 0.5; d < 6 * r && edges.length < 3 && !out; d += 0.5) {
      const X = x + u * d, Y = y + v * d, now = dark(X, Y);
      out = X < 0 || Y < 0 || X > w - 1 || Y > h - 1;
      if (!out && last > level !== now > level) edges.push(d - (0.5 * (now - level)) / (now - last));
      last = now;
    }
    const [a, b, c] = edges;
    if ((b && !(b / a > 1.25 && b / a < 3)) || (c ? !(c / b > 1.2 && c / b < 2.1) : !out)) misses++;
    else {
      if (b) inner.push([x + u * b, y + v * b]);
      if (c) rim.push([x + u * c, y + v * c]);
      else cut++;
    }
    if (misses > 3 || cut > RAYS / 2) return null;
  }
  if (cut) return restOfMark(rim, inner);
  const out = middle(rim), hole = middle(inner);
  // One round thing inside another round thing around the same point.
  if (Math.hypot(out.x - hole.x, out.y - hole.y) > 0.4 * r + 0.3 || !bands(hole.area, out.area) || squareness(rim, out) > 0.1) return null;
  return { x: (out.x + hole.x) / 2, y: (out.y + hole.y) / 2, area: out.area };
}

/** Do the areas inside the pale band and inside the ring go together? */
const bands = (hole: number, all: number) => Math.abs(Math.sqrt(hole / all) * (MARK.ring / MARK.gap) - 1) < 0.3;

/** Middle and size of a mark that the photo's edge cuts: of the two circles around one point that fit best to what is left. */
function restOfMark(rim: Vec[], inner: Vec[]): Seen | null {
  // x² + y² = 2ax + 2by + c for every point of a circle, here with the same a and b for both.
  const sums = [0, 1, 2, 3].map(() => [0, 0, 0, 0, 0]);
  for (const points of [rim, inner]) for (const [x, y] of points) {
    const row = [2 * x, 2 * y, +(points === rim), +(points === inner), x * x + y * y];
    sums.forEach((sum, i) => row.forEach((v, j) => (sum[j] += row[i] * v)));
  }
  const [x, y, c, d] = solve(sums), [all, hole] = [c, d].map((v) => Math.PI * (v + x * x + y * y));
  return bands(hole, all) ? { x, y, area: all } : null;
}

/** 0 for a circle, also when seen at an angle, and about 0.26 for a square, like those in the corners of a QR code: only there 1 / r² swings four times on the way around. */
function squareness(points: Vec[], { x, y }: Seen): number {
  let sum = 0, c = 0, s = 0;
  for (const [px, py] of points) {
    const v = 1 / ((px - x) ** 2 + (py - y) ** 2), a = 4 * Math.atan2(py - y, px - x);
    sum += v;
    c += v * Math.cos(a);
    s += v * Math.sin(a);
  }
  return (2 * Math.hypot(c, s)) / sum;
}

/** Middle and area of a closed shape. */
function middle(points: Vec[]): Seen {
  let area = 0, x = 0, y = 0;
  const [ox, oy] = points[0];
  points.forEach(([px, py], i) => {
    const [qx, qy] = points[(i + 1) % points.length], part = (px - ox) * (qy - oy) - (qx - ox) * (py - oy);
    area += part / 2;
    x += (part * (px + qx - 2 * ox)) / 6;
    y += (part * (py + qy - 2 * oy)) / 6;
  });
  return { x: ox + x / area, y: oy + y / area, area: Math.abs(area) };
}

/** A way the sheet may lie in the photo: from the sheet's millimetres to photo pixels, and which marks say so. */
export type Placing = { toPhoto: Mat; marks: { corner: number; seen: Seen }[] };

/** Every way to match the marks seen to the corners of a sheet, those with four corners first. The printed code decides. */
export function placings(seen: Seen[]): Placing[] {
  const out: Placing[] = [], some = seen.slice().sort((a, b) => b.area - a.area).slice(0, 9);
  // Where there are rings all over the place, like those of a spiral binding, two at the right distance mean nothing.
  for (const count of seen.length < 9 ? [4, 3, 2] : [4, 3]) for (const set of choices(some, count)) {
    const cx = set.reduce((s, m) => s + m.x, 0) / count, cy = set.reduce((s, m) => s + m.y, 0) / count;
    const round = set.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
    for (const corners of choices([0, 1, 2, 3], count)) for (let turn = 0; turn < count; turn++) {
      const marks = corners.map((corner, i) => ({ corner, seen: round[(i + turn) % count] }));
      if (likely(marks)) out.push({ marks, toPhoto: count === 4 ? fourPoints(marks.map((m) => MARKS[m.corner]), marks.map((m) => [m.seen.x, m.seen.y])) : count === 3 ? fromThree(marks) : fromTwo(marks) });
    }
  }
  return out;
}

/**
 * Do distances between marks fit their size? On the sheet a ring is 8 mm wide and the marks are 178, 247 and 304 mm
 * apart. And do the sides meet at something like a right angle?
 */
function likely(marks: Placing["marks"]): boolean {
  const areas = marks.map((m) => m.seen.area), square = marks.every(({ corner, seen: { x, y } }) => {
    const [a, b] = marks.filter((o) => (o.corner + corner) % 2).map((o) => [o.seen.x - x, o.seen.y - y]);
    return !b || Math.abs(a[0] * b[1] - a[1] * b[0]) > 0.6 * Math.hypot(...a) * Math.hypot(...b);
  });
  return square && Math.max(...areas) < 4.5 * Math.min(...areas) && marks.every((a, i) => marks.slice(i + 1).every((b) => {
    const [ax, ay] = MARKS[a.corner], [bx, by] = MARKS[b.corner], size = Math.sqrt(Math.sqrt(a.seen.area * b.seen.area) / Math.PI) / MARK.ring;
    const ratio = Math.hypot(a.seen.x - b.seen.x, a.seen.y - b.seen.y) / size / Math.hypot(ax - bx, ay - by);
    return ratio > 0.55 && ratio < 1.6;
  }));
}

/**
 * Three marks are enough when their sizes count too: things look smaller the farther away they are, so the three areas
 * tell how the sheet is tilted, and with that where the fourth corner must be.
 */
function fromThree(marks: Placing["marks"]): Mat {
  const far = marks.map((m) => Math.cbrt(1 / m.seen.area)), row = (value: (m: Seen) => number) => solve(marks.map(({ corner, seen }, i) => [...MARKS[corner], 1, value(seen) * far[i]]));
  return [...row((m) => m.x), ...row((m) => m.y), ...row(() => 1)] as Mat;
}

/** Two marks give place, size and turn. That is close enough to read the code beside a mark and to go on from there. */
function fromTwo([a, b]: Placing["marks"]): Mat {
  const [ax, ay] = MARKS[a.corner], [bx, by] = MARKS[b.corner], dx = bx - ax, dy = by - ay, u = b.seen.x - a.seen.x, v = b.seen.y - a.seen.y, n = dx * dx + dy * dy, c = (u * dx + v * dy) / n, s = (v * dx - u * dy) / n;
  return [c, -s, a.seen.x - c * ax + s * ay, s, c, a.seen.y - s * ax - c * ay, 0, 0, 1];
}

function* choices<T>(from: T[], count: number, start = 0): Generator<T[]> {
  if (!count) yield [];
  else for (let i = start; i <= from.length - count; i++) for (const rest of choices(from, count - 1, i + 1)) yield [from[i], ...rest];
}

/** Do some of the marks sit together the way they do on a sheet? */
export const marksOfASheet = (seen: Seen[]): boolean => placings(seen).length > 0;
