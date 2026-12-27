import { clamp, median } from "../pen/geom";
import { blobs, type Blob } from "../photo/ink";
import { map8, type Map8, type MapF } from "../photo/raster";
import { labelBoxes } from "./draw";
import { dotsOf, type Cell } from "./layout";
import type { Strokes } from "./strokes";

/** Where something is printed, in pixels, both ends included. `apart`: it could be told from the pen that ran over it. */
type Place = { kind: "label" | "hint" | "dot"; l: number; t: number; r: number; b: number; apart?: boolean };

/** How tall something must be to be the whole label or dot and not just a part of it, in millimetres. A hint has many letters, so one of them is never all of it. */
const WHOLE = { label: 1.7, hint: Infinity, dot: 0.35 };

/** The labels, hints and small dots around the cells. Takes them out of the ink, also where a pen line runs over them. */
export class Print {
  /** Places with a pen line over them. All others are clean already. */
  private readonly crossed: Place[];
  /** How dark clean labels are. */
  private readonly dark: number;
  /** Pixels per millimetre. */
  private readonly scale: number;

  constructor(private readonly ink: MapF, cells: Cell[], X: Strokes["X"], Y: Strokes["Y"], clear: number) {
    const x = (mm: number) => clamp(Math.round(X(mm)), 0, ink.w - 1), y = (mm: number) => clamp(Math.round(Y(mm)), 0, ink.h - 1), dark: number[] = [];
    const place = (kind: Place["kind"], [l, t, r, b]: number[]): Place => ({ kind, l: x(l), t: y(t), r: x(r), b: y(b) });
    const places = cells.map(labelBoxes).flatMap(({ label, hint }) => [place("label", label), ...(hint ? [place("hint", hint)] : [])]);
    places.push(...dotsOf(cells).map(([u, v]) => place("dot", [u - 0.75, v - 0.75, u + 0.75, v + 0.75])));
    this.crossed = places.filter((p) => {
      const was = this.wipe(p, clear);
      if (was && p.kind === "label") dark.push(was);
      return was === null;
    });
    this.dark = median(dark);
    this.scale = X(1) - X(0);
  }

  /** Clears a place and tells how dark the print was. If a pen line runs into it, leaves it: null. */
  private wipe({ l, t, r, b }: Place, clear: number): number | null {
    const { w, d } = this.ink;
    let dark = 0;
    for (let x = l; x <= r; x++) if (d[t * w + x] > clear || d[b * w + x] > clear) return null;
    for (let y = t; y <= b; y++) if (d[y * w + l] > clear || d[y * w + r] > clear) return null;
    for (let y = t; y <= b; y++) for (let x = l, i = y * w + x; x <= r; x++, i++) {
      if (d[i] > dark) dark = d[i];
      d[i] = 0;
    }
    return dark;
  }

  /** Takes print out of `on` where a pen line runs over its place. `full` is how dark the pen is. */
  takeOut(edge: MapF, on: Map8, full: number): void {
    const { w, h, d } = this.ink, level = 1.15 * this.dark, paler = level > 0 && level < 0.75 * full, more = Math.round(0.5 * this.scale);
    for (const p of this.crossed) {
      // Labels are paler than most pens: then only what is darker than the clean ones is the pen.
      if (paler && p.kind === "label") for (let y = p.t; y <= p.b; y++) for (let x = p.l, i = y * w + x; x <= p.r; x++, i++) if (d[i] <= (edge.d[i] = Math.max(edge.d[i], level))) on.d[i] = 0;
      // Whatever stands alone where the print is, is the print; the pen comes in from outside. In a small photo the print is
      // smeared, and on curled paper it lies a little beside its place.
      const l = Math.max(0, p.l - more), t = Math.max(0, p.t - more), r = Math.min(w - 1, p.r + more), b = Math.min(h - 1, p.b + more), here = map8(r - l + 1, b - t + 1);
      for (let y = t; y <= b; y++) here.d.set(on.d.subarray(y * w + l, y * w + r + 1), (y - t) * here.w);
      const { label, list } = blobs(here), alone = list.filter((q) => q.x0 && q.y0 && q.x1 < here.w - 1 && q.y1 < here.h - 1), ids = new Set(alone.map((q) => q.id));
      for (let y = t, k = 0; y <= b; y++) for (let x = l, i = y * w + x; x <= r; x++, i++, k++) if (ids.has(label[k])) d[i] = on.d[i] = 0;
      p.apart = (paler && p.kind === "label") || alone.some((q) => q.y1 - q.y0 >= WHOLE[p.kind] * this.scale);
    }
  }

  /** Pieces of ink that may have some print stuck to them. */
  stuckTo(pieces: Blob[], label: Int32Array): Set<Blob> {
    const ids = new Set<number>();
    for (const { l, t, r, b, apart } of this.crossed) if (!apart) for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) ids.add(label[y * this.ink.w + x]);
    return new Set(pieces.filter((p) => ids.has(p.id)));
  }
}
