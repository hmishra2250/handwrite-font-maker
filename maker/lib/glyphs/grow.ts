import { areaD, FillRule, unionD } from "clipper2-ts";
import { even, thin } from "../pen";
import type { Ink, Vec } from "../types";
import { memo } from "./memo";

/** For each point on the edge: which way is out, and how far it may move out or in before the shape suffers. */
type Skin = { ring: Vec[]; out: Vec[]; wide: number[]; narrow: number[] }[];
const skins = memo<Skin>(1500);

/**
 * Makes strokes heavier (by > 0) or lighter, `by` units on each side. A plain offset fills the eye of an e and breaks
 * hairlines, so near a small opening the edge stops while there is still white, and near a thin stroke while there is
 * still ink.
 */
export function grow(ink: Ink, by: number, key: string): Ink {
  if (!by) return ink;
  const moved = skins(key, () => skin(ink)).map(({ ring, out, wide, narrow }) => ring.map(([x, y], i) => {
    const d = by > 0 ? Math.min(by, wide[i]) : Math.max(by, -narrow[i]);
    return { x: x + out[i][0] * d, y: y + out[i][1] * d };
  }));
  // Where edges folded over each other the area counts twice or negatively; keeping what is positive drops the folds.
  return unionD(moved, FillRule.Positive, 2).filter((p) => Math.abs(areaD(p)) > 60).map((p) => p.map(({ x, y }): Vec => [x, y]));
}

function skin(ink: Ink): Skin {
  const rings = even(thin(ink, 0.3), 10).filter((r) => r.length > 2), edges = rings.flatMap((r) => r.map((p, i) => [...p, ...r[(i + 1) % r.length]]));
  const ax = Float64Array.from(edges, (e) => e[0]), ay = Float64Array.from(edges, (e) => e[1]), bx = Float64Array.from(edges, (e) => e[2]), by = Float64Array.from(edges, (e) => e[3]);
  let first = 0;
  return rings.map((ring) => {
    const n = ring.length, start = first, wide: number[] = [], narrow: number[] = [];
    first += n;
    const out = ring.map((_, i): Vec => {
      const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [dy / l, -dx / l];
    });
    ring.forEach(([px, py], i) => {
      // How far to the next edge across the white, and to the other side of the stroke, straight out and straight in.
      const [nx, ny] = out[i];
      let white = 400, black = 400;
      for (let e = 0; e < ax.length; e++) {
        const ca = nx * (ay[e] - py) - ny * (ax[e] - px), cb = nx * (by[e] - py) - ny * (bx[e] - px);
        if (ca > 0 === cb > 0) continue;
        const gap = Math.abs(e - start - i);
        if (e >= start && e < start + n && (gap < 3 || gap > n - 3)) continue;
        const f = ca / (ca - cb), t = nx * (ax[e] + (bx[e] - ax[e]) * f - px) + ny * (ay[e] + (by[e] - ay[e]) * f - py);
        if (t > 0) white = Math.min(white, t);
        else black = Math.min(black, -t);
      }
      wide.push(Math.max(0, white - Math.max(14, white * 0.45)) / 2);
      narrow.push(Math.max(0, black - Math.max(17, black * 0.4)) / 2);
    });
    return { ring, out, wide: calm(wide), narrow: calm(narrow) };
  });
}

/** Lets a limit fade in along the edge instead of starting at one point: the smallest nearby value, then averaged. */
function calm(v: number[]): number[] {
  const n = v.length, near = (list: number[], i: number, k: number) => list[(i + k + n) % n];
  const low = v.map((_, i) => Math.min(60, near(v, i, -2), near(v, i, -1), v[i], near(v, i, 1), near(v, i, 2)));
  return low.map((_, i) => (near(low, i, -2) + near(low, i, -1) + low[i] + near(low, i, 1) + near(low, i, 2)) / 5);
}
