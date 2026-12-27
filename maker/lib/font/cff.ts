import type { Outline } from "../types";
import { ascii, Bytes } from "./bytes";
import { boxOf, type Box } from "./glyf";
import { cubicSides, type Side } from "./shapes";

/** A glyph for a font with cubic curves. */
export type Traced = { sides: Side[][]; box: Box };
export function drawCubic(outline: Outline): Traced {
  const sides = cubicSides(outline), points = sides.flat().flatMap((s) => [...s.handles, s.end]);
  return { sides, box: boxOf(points.map((p) => p[0]), points.map((p) => p[1])) };
}

/** Numbers as both the shapes and the settings of this format write them: small ones take one byte. */
function number(out: Bytes, v: number): Bytes {
  if (v >= -107 && v <= 107) return out.u8(v + 139);
  if (v >= 108 && v <= 1131) return out.u8(247 + ((v - 108) >> 8), v - 108);
  if (v <= -108 && v >= -1131) return out.u8(251 + ((-v - 108) >> 8), -v - 108);
  return out.u8(28).u16(v);
}

const MOVE = 21, MOVE_X = 22, MOVE_Y = 4, LINE = 5, LINE_X = 6, LINE_Y = 7, CURVE = 8, CURVE_YX = 30, CURVE_XY = 31, END = 14;
/** The drawing program of one glyph: moves, lines and curves, each step measured from the last. Its width comes first. */
function program({ sides }: Traced, advance: number): Uint8Array {
  const out = new Bytes(), stack: number[] = advance ? [advance] : [];
  let x = 0, y = 0, waiting = 0;
  const flush = () => {
    if (waiting) {
      stack.forEach((v) => number(out, v));
      out.u8(waiting);
      stack.length = 0;
    }
    waiting = 0;
  };
  /** Steps of the same kind share one command, as long as they fit in the 48 numbers a reader must hold. */
  const step = (command: number, joins: boolean, ...values: number[]) => {
    if (!joins || waiting !== command || stack.length + values.length > 48) flush();
    if (!waiting) waiting = command;
    stack.push(...values);
  };
  for (const contour of sides) {
    const start = contour.at(-1)!.end, mx = start[0] - x, my = start[1] - y;
    if (!my) step(MOVE_X, false, mx);
    else if (!mx) step(MOVE_Y, false, my);
    else step(MOVE, false, mx, my);
    [x, y] = start;
    contour.forEach(({ handles: [a, b], end }, i) => {
      const dx = end[0] - x, dy = end[1] - y;
      if (a) {
        const p = [a[0] - x, a[1] - y, b[0] - a[0], b[1] - a[1], end[0] - b[0], end[1] - b[1]];
        // A quarter turn from level to upright, or back, leaves out its two zeros.
        if (!p[1] && !p[4]) step(CURVE_XY, false, p[0], p[2], p[3], p[5]);
        else if (!p[0] && !p[5]) step(CURVE_YX, false, p[1], p[2], p[3], p[4]);
        else step(CURVE, true, ...p);
      } else if (i < contour.length - 1) {
        // The last line back to the start is drawn by itself.
        if (!dy) step(LINE_X, false, dx);
        else if (!dx) step(LINE_Y, false, dy);
        else step(LINE, true, dx, dy);
      }
      [x, y] = end;
    });
    if (!contour.at(-1)!.handles.length) [x, y] = contour.at(-2)!.end;
  }
  flush();
  stack.forEach((v) => number(out, v));
  return out.u8(END).done();
}

/** A list of items with their lengths. */
function index(items: Uint8Array[]): Uint8Array {
  const out = new Bytes().u16(items.length);
  if (!items.length) return out.done();
  const size = items.reduce((n, d) => n + d.length, 1), width = size < 0x100 ? 1 : size < 0x10000 ? 2 : size < 0x1000000 ? 3 : 4;
  out.u8(width);
  let at = 1;
  for (const length of [...items.map((d) => d.length), 0]) {
    for (let i = width - 1; i >= 0; i--) out.u8(at >>> (8 * i));
    at += length;
  }
  items.forEach((d) => out.add(d));
  return out.done();
}

/** The format has 391 names built in; ours come after those. */
const OWN_NAMES = 391;
/** The `CFF ` table: all shapes as cubic curves, with the glyphs' names. */
export function cff(glyphs: { name: string; advance: number; shape: Traced }[], font: { postScript: string; box: Box }): Uint8Array {
  const head = new Uint8Array([1, 0, 4, 4]), name = index([ascii(font.postScript)]), names = index(glyphs.slice(1).map((g) => ascii(g.name)));
  const none = index([]), charset = new Bytes().u8(0).u16(...glyphs.slice(1).map((_, i) => OWN_NAMES + i)).done(), programs = index(glyphs.map((g) => program(g.shape, g.advance)));
  // Usual width 0: glyphs that differ, which is nearly all, state their own.
  const widths = new Uint8Array([139, 20, 139, 21]);
  /** Places are written in five bytes whatever their size, so that the settings do not change length as they are filled in. */
  const settings = (charsetAt: number, programsAt: number, privateAt: number) => {
    const out = new Bytes(), place = (v: number) => out.u8(29).u32(v);
    font.box.forEach((v) => number(out, v));
    out.u8(5);
    place(charsetAt).u8(15);
    place(programsAt).u8(17);
    number(out, widths.length);
    place(privateAt).u8(18);
    return index([out.done()]);
  };
  const charsetAt = head.length + name.length + settings(0, 0, 0).length + names.length + none.length, programsAt = charsetAt + charset.length, end = programsAt + programs.length;
  const out = new Bytes();
  for (const part of [head, name, settings(charsetAt, programsAt, end), names, none, charset, programs, widths]) out.add(part);
  return out.done();
}
