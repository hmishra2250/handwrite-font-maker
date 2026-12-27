import { strokesToInk } from "../pen";
import { dist, lerp, resample } from "../pen/geom";
import type { Vec } from "../types";
import { memo, short } from "./memo";
import { shapeOf, type Shape } from "./shape";

/** A smooth path through a few points (centripetal Catmull-Rom, which never overshoots between points far apart). */
function through(p: Vec[]): Vec[] {
  if (p.length < 3) return p;
  const beyond = (a: Vec, b: Vec): Vec => [2 * a[0] - b[0], 2 * a[1] - b[1]], q = [beyond(p[0], p[1]), ...p, beyond(p[p.length - 1], p[p.length - 2])], out: Vec[] = [p[0]];
  for (let i = 1; i < q.length - 2; i++) {
    const t0 = 0, t1 = t0 + Math.sqrt(dist(q[i - 1], q[i])), t2 = t1 + Math.sqrt(dist(q[i], q[i + 1])), t3 = t2 + Math.sqrt(dist(q[i + 1], q[i + 2])), steps = Math.max(2, Math.ceil(dist(q[i], q[i + 1]) / 12));
    const mix = (a: Vec, b: Vec, ta: number, tb: number, t: number): Vec => [lerp(a[0], b[0], (t - ta) / (tb - ta)), lerp(a[1], b[1], (t - ta) / (tb - ta))];
    for (let s = 1; s <= steps; s++) {
      const t = lerp(t1, t2, s / steps), a1 = mix(q[i - 1], q[i], t0, t1, t), a2 = mix(q[i], q[i + 1], t1, t2, t), a3 = mix(q[i + 1], q[i + 2], t2, t3, t);
      out.push(mix(mix(a1, a2, t0, t2, t), mix(a2, a3, t1, t3, t), t1, t2, t));
    }
  }
  return out;
}

const drawn = memo<Shape>(1500);

/**
 * Strokes made with this person's pen, given by a few points each. A straight and even line would look printed next to
 * handwriting, so the hand sways and presses a little, the same way every time for the same `key`. A stroke whose
 * first corner is sharp is given in two parts by repeating the point.
 */
export function draw(key: string, strokes: Vec[][], pen: number): Shape {
  const name = short(`${key} ${pen.toFixed(1)} ${strokes.map((s) => s.map((p) => p.map(Math.round).join()).join(" ")).join("|")}`);
  return drawn(name, () => {
    let seed = 7;
    for (const c of key) seed = (seed * 31 + c.codePointAt(0)!) % 9973;
    const paths: Vec[][] = [], press: number[][] = [];
    strokes.forEach((s, k) => {
      const corners = s.flatMap((p, i) => (i && p[0] === s[i - 1][0] && p[1] === s[i - 1][1] ? [i] : [])), parts = [0, ...corners].map((from, i) => s.slice(from, corners[i] ?? s.length));
      const path = parts.flatMap((part, i) => resample(through(part), 9).slice(i ? 1 : 0)), a = seed + k * 2.4, size = Math.min(4.5, path.length * 0.35);
      paths.push(path.map(([x, y], i): Vec => [x + size * Math.sin(a + i * 0.13), y + size * Math.sin(a * 1.7 + i * 0.17)]));
      press.push(path.map((_, i) => 0.5 + 0.045 * Math.sin(a * 2.3 + i * 0.11)));
    });
    const { ink, dx } = strokesToInk(paths, pen, press);
    return shapeOf(ink.map((r) => r.map(([x, y]): Vec => [x - dx, y])), name);
  });
}
