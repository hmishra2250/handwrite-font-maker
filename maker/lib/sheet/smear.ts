import { clamp, median } from "../pen/geom";
import { inkOf, type Mask } from "../photo/ink";
import { blur, mapF, percentile, sample, type Map8, type MapF } from "../photo/raster";
import { MARK, MARKS } from "./layout";
import type { Flat } from "./strokes";

/** `looks` tells how wide a line of a given width seems to be in this ink, in millimetres. */
export type Seen = { ink: MapF; noise: number; looks: (width: number) => number };

/** How dark the pen usually is. */
export const darkness = ({ ink, noise }: Pick<Seen, "ink" | "noise">) => Math.max(0.3, percentile(ink.d.filter((v) => v > 0.1 && v > 6 * noise), 0.85));

/**
 * The ink on a flattened page, as good as the photo allows. In the dark a photo is grainy; it gets smoothed a little, and
 * only as far as needed, so that the grain does not break thin lines. Where the pen stands out well from the grain, part of
 * the camera's smear is taken back instead, so that narrow loops open again: edges get 2 - 1/√2 times as steep.
 */
export function inkSeen(rows: Map8, there: Mask, smear: number, S: number): Seen {
  // The tinted bands are wider than the reach, so they count as paper. Pens are at most 2 mm wide.
  const reach = 1.1 * S, { w, h } = rows;
  let { ink, noise } = inkOf(rows, reach, there);
  const more = 0.4 * smear * clamp((noise / darkness({ ink, noise }) - 0.05) / 0.05, 0, 1);
  if (more > 0.02) {
    ({ ink, noise } = inkOf(blur({ w, h, d: Float32Array.from(rows.d) }, more * S), reach, there));
    smear = Math.hypot(smear, more);
  }
  if (smear < 0.14 || noise > 0.03 * darkness({ ink, noise })) return { ink, noise, looks: (p) => looks(p, (x) => line(x, p, smear)) };
  const soft = blur(ink, smear * S).d, out = mapF(w, h);
  for (let i = 0; i < out.d.length; i++) out.d[i] = Math.max(0, 2 * ink.d[i] - soft[i]);
  return { ink: out, noise: 1.7 * noise, looks: (p) => looks(p, (x) => 2 * line(x, p, smear) - line(x, p, Math.SQRT2 * smear)) };
}

/**
 * How far the camera smears an edge, in millimetres, measured where it is known what was printed: at the corner marks.
 * Along a line from the middle of a mark outwards, e goes from 0 in the black to 1 in the white and back, three times in
 * all. The sum of e (1 - e) grows with the smear, is s / √π for each edge, and does not mind grain or rings that run into
 * each other.
 */
export function smearOf({ grey, x0, y0, scale: S }: Flat): number {
  const all: number[] = [], RAYS = 32, STEP = 0.05, END = MARK.ring + 1.2;
  for (const [cx, cy] of MARKS) {
    const at = (ray: number, r: number) => sample(grey, (cx + Math.cos((ray / RAYS) * 2 * Math.PI) * r - x0) * S - 0.5, (cy + Math.sin((ray / RAYS) * 2 * Math.PI) * r - y0) * S - 0.5);
    const rays = Array.from({ length: RAYS }, (_, k) => k), black = median(rays.map((k) => at(k, 0.4)));
    for (const k of rays) {
      const white = median([-1, 0, 1].flatMap((side) => [at(k + side, END - 0.2), at(k + side, END), at(k + side, END + 0.2)]));
      let sum = 0;
      for (let r = 0; r < END; r += STEP) {
        const e = (at(k, r) - black) / (white - black);
        sum += e * (1 - e) * STEP;
      }
      if (white - black > 40) all.push((sum * Math.sqrt(Math.PI)) / 3);
    }
  }
  return Math.max(0, median(all));
}

/** Winitzki's formula, right to a thousandth. */
const erf = (x: number) => Math.sign(x) * Math.sqrt(1 - Math.exp((-x * x * (4 / Math.PI + 0.147 * x * x)) / (1 + 0.147 * x * x)));
/** How much ink there is `x` from the middle of a line of width p after a smear of s. */
const line = (x: number, p: number, s: number) => (erf((x + p / 2) / (Math.SQRT2 * s + 1e-6)) - erf((x - p / 2) / (Math.SQRT2 * s + 1e-6))) / 2;
/** How wide a line looks when its edge is looked for as `edges` does. `ink` is how much of it there is at a distance from its middle. */
function looks(p: number, ink: (x: number) => number): number {
  const STEP = 0.02, d = Array.from({ length: Math.ceil((p / 2 + 1.5) / STEP) }, (_, i) => Math.max(0, ink(i * STEP)));
  const usual = d.reduce((sum, v) => sum + v * v, 0) / d.reduce((sum, v) => sum + v, 0), over = d.map((v, i) => v - Math.min(0.5 * usual, 0.4 * d[Math.max(0, i - 0.3 / STEP)])), i = over.findIndex((v) => v <= 0);
  return 2 * STEP * (i - 1 + over[i - 1] / (over[i - 1] - over[i]));
}

/** The real width of the pen, in millimetres. Where the smear hides it, the usual width of pens decides. */
export function truePen(seen: number, looks: Seen["looks"]): number {
  let best = seen, least = Infinity;
  for (let p = 0.12; p < 3; p *= 1.03) {
    const off = ((looks(p) - seen) / 0.03) ** 2 + (Math.log(p / 0.45) / 0.4) ** 2;
    if (off < least) [best, least] = [p, off];
  }
  // Taking off more than half would leave gaps wherever the pen was light.
  return clamp(best, seen / 2, seen);
}
