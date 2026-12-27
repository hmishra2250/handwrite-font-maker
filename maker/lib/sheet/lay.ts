import { apply, map8, mapF, sample, solve, type Map8, type MapF } from "../photo/raster";
import { HEAD_COLUMNS, readChars, readHead, textColumns, type Head } from "./code";
import { AREA, CODE, MARKS, sheetPage, type SheetPage } from "./layout";
import type { Placing } from "./marks";

/** From the sheet's millimetres to photo pixels. */
export type Place = (x: number, y: number) => [number, number];

/** Reads columns of the printed code whose left edge is at `x`. Each dot is compared with the lightest and darkest around it. */
function columnsAt(light: Map8, place: Place, x: number, count: number, dx = 0, dy = 0): number[] {
  const v = new Float32Array(count * 8);
  for (let c = 0; c < count; c++) for (let r = 0; r < 8; r++) {
    let sum = 0;
    for (const [a, b] of [[0, 0], [-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22]]) sum += sample(light, ...place(x + dx + c + 0.5 + a, CODE.y + dy + r + 0.5 + b));
    v[c * 8 + r] = sum;
  }
  return Array.from({ length: count }, (_, c) => {
    const near = v.subarray(Math.max(0, c - 3) * 8, Math.min(count, c + 4) * 8), level = (Math.min(...near) + Math.max(...near)) / 2;
    return v.subarray(c * 8, c * 8 + 8).reduce((byte, d) => byte * 2 + (d < level ? 1 : 0), 0);
  });
}

/** Small shifts to try when the paper is bent near the code, nearest first. */
const SHIFTS = Array.from({ length: 13 * 13 }, (_, i) => [(i % 13) - 6, Math.floor(i / 13) - 6].map((v) => v * 0.2)).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));

/** The way the sheet lies for which the printed code makes sense. */
export function readCode(light: Map8, ways: Placing[]): { way: Placing; head: Head } | null {
  for (const [dx, dy] of SHIFTS) for (const way of ways) for (const x of CODE.heads) {
    const head = readHead(columnsAt(light, (u, v) => apply(way.toPhoto, u, v), x, HEAD_COLUMNS, dx, dy));
    if (head) return { way, head };
  }
  return null;
}

/** A known place: sheet millimetres and photo pixels. */
type Known = { x: number; y: number; u: number; v: number };

/**
 * How bent paper lies in the photo. The corner marks give a rough idea; from there the small dots between the cells are
 * looked for one after the other, each near where its neighbours say it should be.
 */
export class Lay {
  private known: Known[];
  private readonly nodes: { u: MapF; v: MapF };
  /** Share of the dots in the photo that were found. */
  readonly seen: number;

  constructor(private light: Map8, private way: Placing, dots: [number, number][]) {
    this.known = way.marks.map(({ corner, seen }) => ({ x: MARKS[corner][0], y: MARKS[corner][1], u: seen.x, v: seen.y }));
    let todo = dots;
    for (let more = true; more && todo.length; ) {
      const near = todo.filter(([x, y]) => this.known.some((k) => Math.hypot(k.x - x, k.y - y) < 32));
      const found = near.flatMap(([x, y]) => this.dot(x, y) ?? []), all = [...this.known, ...found];
      // A dot that does not agree with its neighbours is something else.
      const good = found.filter((d) => {
        const [u, v] = this.guess(d.x, d.y, all.filter((k) => k !== d));
        return Math.hypot(u - d.u, v - d.v) < 0.7 * this.scaleAt(d.x, d.y);
      });
      this.known.push(...good);
      todo = todo.filter((d) => !near.includes(d));
      more = near.length > 0;
    }
    const cols = Math.ceil((AREA.w + 2 * RIM) / NODE) + 1, rows = Math.ceil((AREA.h + 2 * RIM) / NODE) + 1;
    this.nodes = { u: mapF(cols, rows), v: mapF(cols, rows) };
    for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < cols; c++, i++) [this.nodes.u.d[i], this.nodes.v.d[i]] = this.guess(c * NODE - RIM, r * NODE - RIM, this.known);
    const there = dots.map(([x, y]) => this.place(x, y)).filter(([u, v]) => u >= 0 && v >= 0 && u < light.w && v < light.h);
    this.seen = (this.known.length - way.marks.length) / Math.max(1, there.length);
  }

  /** Photo pixels per millimetre around a place. */
  scaleAt(x: number, y: number): number {
    const [u, v] = apply(this.way.toPhoto, x, y), [a, b] = apply(this.way.toPhoto, x + 1, y), [c, d] = apply(this.way.toPhoto, x, y + 1);
    return Math.sqrt(Math.abs((a - u) * (d - v) - (c - u) * (b - v)));
  }

  place: Place = (x, y) => {
    const c = (x + RIM) / NODE, r = (y + RIM) / NODE;
    return [sample(this.nodes.u, c, r), sample(this.nodes.v, c, r)];
  };

  /** Where the known places around a point say it is: the rough idea plus a plane through what is off nearby. */
  private guess(x: number, y: number, known: Known[]): [number, number] {
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0;
    const a = [0, 0, 0], b = [0, 0, 0];
    for (const k of known) {
      const dx = k.x - x, dy = k.y - y, far = (dx * dx + dy * dy) / 300, w = 1 / (1 + far * far), [u, v] = apply(this.way.toPhoto, k.x, k.y), du = (k.u - u) * w, dv = (k.v - v) * w;
      n += w;
      sx += w * dx;
      sy += w * dy;
      xx += w * dx * dx;
      xy += w * dx * dy;
      yy += w * dy * dy;
      [1, dx, dy].forEach((d, i) => {
        a[i] += du * d;
        b[i] += dv * d;
      });
    }
    // The small extra on the diagonal keeps the plane flat where there is too little to go by.
    const rows = [[n, sx, sy], [sx, xx + 20, xy], [sy, xy, yy + 20]], [u, v] = apply(this.way.toPhoto, x, y);
    return [u + solve(rows.map((r, i) => [...r, a[i]]))[0], v + solve(rows.map((r, i) => [...r, b[i]]))[0]];
  }

  /** Looks for a small dot standing alone near where it should be. */
  private dot(x: number, y: number): Known | null {
    const [u, v] = this.guess(x, y, this.known), near = Math.min(...this.known.map((k) => Math.hypot(k.x - x, k.y - y))), reach = Math.round((1 + near * 0.05) / GRAIN), side = 2 * (reach + 5) + 1, half = reach + 5;
    const o = apply(this.way.toPhoto, x, y), p = apply(this.way.toPhoto, x + GRAIN, y), q = apply(this.way.toPhoto, x, y + GRAIN), ax = p[0] - o[0], ay = p[1] - o[1], bx = q[0] - o[0], by = q[1] - o[1];
    if (u < 0 || v < 0 || u >= this.light.w || v >= this.light.h) return null;
    const d = new Float32Array(side * side);
    for (let r = -half, i = 0; r <= half; r++) for (let c = -half; c <= half; c++, i++) d[i] = sample(this.light, u + c * ax + r * bx, v + c * ay + r * by);
    let best = 0.12, at = -1, paper = 0;
    for (let r = -reach; r <= reach; r++) for (let c = -reach; c <= reach; c++) {
      const i = (r + half) * side + c + half, inside = (d[i] + d[i - 1] + d[i + 1] + d[i - side] + d[i + side]) / 5;
      const around = Math.min(d[i - 4], d[i + 4], d[i - 4 * side], d[i + 4 * side], d[i - 3 - 3 * side], d[i + 3 - 3 * side], d[i - 3 + 3 * side], d[i + 3 + 3 * side]);
      const score = 1 - inside / Math.max(1, around) - 0.02 * Math.hypot(r, c) * GRAIN;
      if (score > best) [best, at, paper] = [score, i, around];
    }
    if (at < 0) return null;
    let sum = 0, sr = 0, sc = 0;
    for (let r = -3; r <= 3; r++) for (let c = -3; c <= 3; c++) {
      const w = Math.max(0, paper - d[at + r * side + c]);
      sum += w;
      sr += w * r;
      sc += w * c;
    }
    const r = Math.floor(at / side) - half + sr / sum, c = (at % side) - half + sc / sum;
    return { x, y, u: u + c * ax + r * bx, v: v + c * ay + r * by };
  }
}
/** Millimetres between the places the sheet's position is worked out for, how far they go beyond the printed area, and the fineness of the search for a dot. */
const NODE = 6, RIM = 6, GRAIN = 0.2;

/** Which page this is, with its cells. For the visitor's own characters the second part of the code is needed too. */
export function pageFrom(light: Map8, head: Head, place: Place): SheetPage | null {
  if (head.set !== "custom") return sheetPage(head.set, head.page, head.pages);
  for (const [dx, dy] of SHIFTS) {
    const chars = readChars(columnsAt(light, place, CODE.chars, textColumns(head.size), dx, dy), head.size);
    if (chars) return sheetPage("custom", head.page, head.pages, chars);
  }
  return null;
}

/** The sheet seen straight from above: `scale` pixels per millimetre, starting at `x0`, `y0`. In colour and in grey. */
export function flatten(rgba: ArrayLike<number>, w: number, h: number, place: Place, x0: number, y0: number, W: number, H: number, scale: number): { rgba: Uint8ClampedArray; grey: Map8 } {
  const out = new Uint8ClampedArray(W * H * 4), grey = map8(W, H), step = 32, across = Math.ceil(W / step) + 1;
  const line = (y: number) => Float32Array.from({ length: across * 2 }, (_, i) => place(x0 + ((i >> 1) * step + 0.5) / scale, y0 + (y + 0.5) / scale)[i & 1]);
  for (let top = 0, a = line(0); top < H; top += step) {
    // Places are worked out for every 32nd pixel and read off in between.
    const b = line(top + step);
    for (let y = top; y < Math.min(H, top + step); y++) for (let c = 0, f = (y - top) / step; c + 1 < across; c++) {
      let u = a[2 * c] * (1 - f) + b[2 * c] * f, v = a[2 * c + 1] * (1 - f) + b[2 * c + 1] * f;
      const du = (a[2 * c + 2] * (1 - f) + b[2 * c + 2] * f - u) / step, dv = (a[2 * c + 3] * (1 - f) + b[2 * c + 3] * f - v) / step;
      for (let x = c * step, o = y * W + x, end = Math.min(W, x + step); x < end; x++, o++, u += du, v += dv) {
        const p = u < 0 ? 0 : u > w - 1.001 ? w - 1.001 : u, q = v < 0 ? 0 : v > h - 1.001 ? h - 1.001 : v, px = p | 0, py = q | 0, fx = p - px, fy = q - py;
        const i = (py * w + px) * 4, j = i + w * 4, A = (1 - fx) * (1 - fy), B = fx * (1 - fy), C = (1 - fx) * fy, D = fx * fy;
        const red = A * rgba[i] + B * rgba[i + 4] + C * rgba[j] + D * rgba[j + 4], green = A * rgba[i + 1] + B * rgba[i + 5] + C * rgba[j + 1] + D * rgba[j + 5], blue = A * rgba[i + 2] + B * rgba[i + 6] + C * rgba[j + 2] + D * rgba[j + 6];
        out[4 * o] = red;
        out[4 * o + 1] = green;
        out[4 * o + 2] = blue;
        out[4 * o + 3] = 255;
        grey.d[o] = 0.3 * red + 0.59 * green + 0.11 * blue + 0.5;
      }
    }
    a = b;
  }
  return { rgba: out, grey };
}
