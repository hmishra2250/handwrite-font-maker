import type { Outline } from "../types";
import { Bytes } from "./bytes";
import { quadraticSides } from "./shapes";

/** One glyph as TrueType stores it: a row of points per contour, some on the edge and some steering it. */
export type Drawn = { ends: number[]; x: number[]; y: number[]; on: boolean[]; box: Box };
/** Smallest and largest x and y. */
export type Box = [x0: number, y0: number, x1: number, y1: number];

export const boxOf = (x: number[], y: number[]): Box => (x.length ? [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] : [0, 0, 0, 0]);

export function drawTrueType(outline: Outline): Drawn {
  const ends: number[] = [], x: number[] = [], y: number[] = [], on: boolean[] = [];
  const add = ([px, py]: number[], edge: boolean) => {
    x.push(px);
    y.push(py);
    on.push(edge);
  };
  for (const sides of quadraticSides(outline)) {
    // Each side ends where the next begins, so the last end stands for the start.
    add(sides.at(-1)!.end, true);
    sides.forEach(({ handles, end }, i) => {
      handles.forEach((h) => add(h, false));
      if (i < sides.length - 1) add(end, true);
    });
    ends.push(x.length - 1);
  }
  return { ends, x, y, on, box: boxOf(x, y) };
}

/** The `glyf` table with all shapes, and `loca`, which says where each starts. */
export function glyf(glyphs: Drawn[]): { glyf: Uint8Array; loca: Uint8Array; long: boolean } {
  const out = new Bytes(), starts = glyphs.map((g) => {
    const at = out.length;
    if (g.ends.length) out.add(oneGlyph(g)).pad(2);
    return at;
  });
  starts.push(out.length);
  // Browsers refuse an empty table, which a font without any ink would have.
  if (!out.length) out.u8(0);
  const long = out.length > 0x1fffe, loca = new Bytes();
  if (long) loca.u32(...starts);
  else loca.u16(...starts.map((s) => s / 2));
  return { glyf: out.done(), loca: loca.done(), long };
}

function oneGlyph({ ends, x, y, on, box }: Drawn): Uint8Array {
  const flags: number[] = [], xs = new Bytes(), ys = new Bytes();
  let px = 0, py = 0;
  x.forEach((_, i) => {
    const dx = x[i] - px, dy = y[i] - py;
    [px, py] = [x[i], y[i]];
    // A step takes no byte when it is zero, one byte up to 255 with the sign in the flag, and two beyond.
    const step = (d: number, bytes: Bytes, short: number, same: number) => {
      if (!d) return same;
      if (Math.abs(d) < 256) {
        bytes.u8(Math.abs(d));
        return d > 0 ? short | same : short;
      }
      bytes.u16(d);
      return 0;
    };
    flags.push((on[i] ? 1 : 0) | step(dx, xs, 2, 16) | step(dy, ys, 4, 32));
  });
  const out = new Bytes().u16(ends.length, ...box, ...ends, 0);
  for (let i = 0; i < flags.length; ) {
    let again = 0;
    while (again < 255 && flags[i + again + 1] === flags[i]) again++;
    if (again > 1) out.u8(flags[i] | 8, again);
    else for (let k = 0; k <= again; k++) out.u8(flags[i]);
    i += again + 1;
  }
  return out.add(xs.done()).add(ys.done()).done();
}
