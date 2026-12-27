import type { Box, Ink, Ring, Vec } from "../types";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, f: number) => a + (b - a) * f;
export const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function median(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Signed area: positive when the ring runs anticlockwise with y up. */
export function area(ring: Ring): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) sum += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return sum / 2;
}
export const inkArea = (ink: Ink) => ink.reduce((s, r) => s + area(r), 0);
export const perimeter = (ring: Ring) => ring.reduce((s, p, i) => s + dist(p, ring[(i + 1) % ring.length]), 0);

/** Smallest box around some points. An empty list gives a zero box. */
export function bounds(paths: Iterable<Iterable<Vec>>): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const path of paths) for (const [x, y] of path) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  return x0 > x1 ? { x: 0, y: 0, w: 0, h: 0 } : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export const move = (ink: Ink, dx: number, dy: number): Ink => ink.map((r) => r.map(([x, y]): Vec => [x + dx, y + dy]));

/** The width of the pen: ink area against the length of its edge. Right for strokes; a dot reads as its radius. */
export function penWidth(ink: Ink): number {
  const edge = ink.reduce((s, r) => s + perimeter(r), 0);
  return edge ? (2 * inkArea(ink)) / edge : 0;
}

/** Points at an even spacing close to `step` along an open path, keeping both ends. */
export function resample(points: Vec[], step: number): Vec[] {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  if (points.length < 2 || total === 0) return points.slice(0, 1);
  const n = Math.max(1, Math.round(total / step)), out: Vec[] = [points[0]];
  let i = 1, walked = 0;
  for (let k = 1; k < n; k++) {
    const target = (total * k) / n;
    let seg = dist(points[i - 1], points[i]);
    while (walked + seg < target && i < points.length - 1) {
      walked += seg;
      i++;
      seg = dist(points[i - 1], points[i]);
    }
    const f = seg ? (target - walked) / seg : 0;
    out.push([lerp(points[i - 1][0], points[i][0], f), lerp(points[i - 1][1], points[i][1], f)]);
  }
  out.push(points[points.length - 1]);
  return out;
}
