import { even, swell, thin } from "../pen";
import { bounds, median, move, penWidth } from "../pen/geom";
import type { Blob } from "../photo/ink";
import type { Map8 } from "../photo/raster";
import { outline, settle } from "../photo/trace";
import { SMALL, TALL, usualScale } from "../scale";
import type { Flag, Letter, Ring } from "../types";
import { ROW, type Cell, type SheetPage } from "./layout";
import { maybeDot, shareOut } from "./share";
import { truePen } from "./smear";
import { strokesOn, type Flat } from "./strokes";

/** Makes letters of the ink on a flattened page, and tells which cells are empty. `name` goes into the ids of the letters. */
export function lettersOn(flat: Flat, { cells }: SheetPage, name: string): { letters: Letter[]; empty: Cell[] } {
  const strokes = strokesOn(flat, cells), { ink, edge, label, peak, stuck, pen, full, looks, top, Y } = strokes, { owner, has, cut } = shareOut(strokes, cells), S = flat.scale, dot = pen * pen;
  const shapes = cells.map((cell, c) => {
    // A speck is no part of a letter that has no dots, nor is something small and much paler than the rest. Real dots look
    // a little paler too. A dot alone is no letter.
    const [main] = has[c], dotted = hasDots(cell.ch), parts = has[c].filter((p) => p === main || p.size > 6 * dot || ((dotted || p.size > 1.2 * dot) && !(peak[p.id] < (dotted ? 0.3 : 0.5) * peak[main.id])));
    for (const p of has[c]) if (!parts.includes(p)) owner[p.id] = -1;
    if (!main) return null;
    const area = { x0: Math.min(...parts.map((p) => p.x0)), y0: Math.min(...parts.map((p) => p.y0)), x1: Math.max(...parts.map((p) => p.x1)), y1: Math.max(...parts.map((p) => p.y1)) };
    if (!maybeDot(cell.ch) && Math.max(area.x1 - area.x0, area.y1 - area.y0) < 1.2 * S) return null;
    const shape = outline({ ink, edge }, { map: label, w: ink.w, h: ink.h }, owner, c, area);
    return shape && { ...shape, cutOff: !within(flat.inside, area, top, S), stuck: parts.some((p) => stuck.has(p)), size: parts.reduce((sum, p) => sum + p.size, 0) };
  });

  // The camera's smear makes lines look wider than they are; that much is taken off again on every side.
  const seen = Math.abs(penWidth(shapes.flatMap((s) => s?.rings ?? []))), extra = (seen - truePen(seen / S, looks) * S) / 2;
  const { base, scale } = sizes(cells, shapes, Y, S, extra), letters: Letter[] = [], empty: Cell[] = [];
  cells.forEach((cell, c) => {
    const shape = shapes[c], line = Y(cell.y + ROW.base) + base, set = shape && settle(shape, () => line, scale, pen), slim = set ? even(swell(thin(set.ink), -extra * scale)) : [];
    if (!shape || !set || !slim.length) return void empty.push(cell);
    const b = bounds(slim), flags: Flag[] = [];
    if (cut.has(c) || shape.stuck) flags.push("touching");
    if (shape.cutOff) flags.push("cut-off");
    // Small dots always look paler.
    if (shape.size > 6 * dot && shape.dark < 0.55 * full) flags.push("faint");
    const from = { page: name, box: { x: (set.x0 + b.x) / scale, y: top + line - (b.y + b.h) / scale, w: b.w / scale, h: b.h / scale } };
    letters.push({ id: `${name}-${c}`, ch: cell.ch, source: "sheet", ink: move(slim, -b.x, 0), sure: flags.includes("touching") ? 0.96 : flags.length ? 0.99 : 0.9999, ...(flags.length ? { flags } : {}), from });
  });
  return { letters, empty };
}

/** Characters that have small parts of their own. */
const hasDots = (ch: string) => /[ij!?:;%"=]/.test(ch) || !/^[!-~]$/.test(ch);

/** Was all of this area in the photo? `inside` has one value for each square millimetre. */
function within({ w, h, d }: Map8, { x0, y0, x1, y1 }: Pick<Blob, "x0" | "y0" | "x1" | "y1">, top: number, S: number): boolean {
  for (let y = Math.floor((y0 + top - 2) / S); y <= (y1 + top + 2) / S; y++) for (let x = Math.floor((x0 - 2) / S); x <= (x1 + 2) / S; x++) if (x < 0 || y < 0 || x >= w || y >= h || !d[y * w + x]) return false;
  return true;
}

/**
 * How big this person writes and where they really put the baseline: people keep a steady distance from the printed one.
 * The printed bands have a say too, which decides when there are only a few letters to go by.
 */
function sizes(cells: Cell[], shapes: ({ rings: Ring[] } | null)[], Y: (mm: number) => number, S: number, extra: number): { base: number; scale: number } {
  const small: number[] = [], tall: number[] = [], low: number[] = [], xh = (ROW.base - ROW.middle) * S, cap = (ROW.base - ROW.top) * S;
  cells.forEach(({ ch, y }, c) => {
    const plain = ch.normalize("NFD")[0], into = SMALL.includes(plain) ? small : TALL.includes(plain) || /[A-Z0-9]/.test(plain) ? tall : null, shape = shapes[c];
    if (!into || !shape) return;
    // The largest piece is the letter without its accent.
    const { y: high, h } = shape.rings.map((r) => bounds([r])).reduce((a, b) => (b.h > a.h ? b : a)), line = Y(y + ROW.base);
    into.push(line - high - extra);
    if (!/[JQ]/.test(plain)) low.push(high + h - extra - line);
  });
  const base = median([...low, 0, 0, 0]), size = median([...small.map((v) => (v + base) / xh), ...tall.map((v) => (v + base) / cap), 1, 1, 1]);
  const usual = (seen: number[], guide: number) => median([...seen.map((v) => v + base), ...Array<number>(3).fill(guide * size)]), x = usual(small, xh), t = usual(tall, cap);
  return { base, scale: usualScale(x, Math.min(2.3 * x, Math.max(1.1 * x, t))) };
}
