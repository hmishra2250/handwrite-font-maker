import { median } from "../pen/geom";
import type { Blob } from "../photo/ink";
import type { MapF } from "../photo/raster";
import { ROW, type Cell } from "./layout";
import type { Strokes } from "./strokes";

/** Whose ink is whose: the owner of each piece by its number (-1 for nobody's), the pieces of each cell, and cells whose letter was cut from a neighbour. */
export type Shares = { owner: number[]; has: Blob[][]; cut: Set<number> };

/** Gives every piece of ink to a cell. A piece that sticks out of its cell stays whole; only letters that touch are cut apart. */
export function shareOut({ ink, label, pieces, pen, X, Y }: Strokes, cells: Cell[]): Shares {
  const { w, h } = ink, S = X(1) - X(0), dot = pen * pen, owner: number[] = Array(Math.max(0, ...pieces.map((p) => p.id)) + 1).fill(-1), has = cells.map((): Blob[] => []), cut = new Set<number>();
  const parts = partsOf(ink, label, owner.length, cells, X, Y);
  // Most of a piece lies in its own cell.
  const home = new Map(pieces.map((p) => [p, [...parts[p.id]].reduce((a, b) => (b[1].size > a[1].size ? b : a))[0]]));
  // How much ink a letter usually takes.
  const full = new Map<number, number>();
  for (const [p, cell] of home) if (cell >= 0) full.set(cell, (full.get(cell) ?? 0) + p.size);
  const usual = median([...full.values()]);
  const give = (p: Blob, cell: number) => has[cell].push(p) && (owner[p.id] = cell);
  for (const p of pieces) {
    const at = home.get(p)!;
    if (at < 0) continue;
    const joined = spanned(p, at), other = joined.length > 1 ? -1 : stacked(p, at);
    if (joined.length > 1) split(p, joined);
    else if (other >= 0) split(p, [Math.min(at, other), Math.max(at, other)], true);
    else give(p, p.size < 8 * dot ? nearest(p, at) : at);
  }
  return { owner, has, cut };

  /** Is there no other ink in this cell that could be its letter? */
  function lacks(c: number, p: Blob): boolean {
    return !pieces.some((o) => o !== p && home.get(o) === c && o.size > 4 * dot);
  }

  /** The cells one piece fills because letters touch: a good part of it, or enough for a letter, is in a cell that has no letter of its own. */
  function spanned(p: Blob, at: number): number[] {
    const out = [at], goesOn = (c: number, way: number) => {
      const part = parts[p.id].get(c), cell = cells[c];
      if (!part || cell?.row !== cells[at].row || part.size < Math.max(3 * dot, 0.12 * p.size)) return false;
      const reach = way > 0 ? part.x1 - X(cell.x) : X(cell.x + cell.w) - part.x0;
      return (reach > 0.45 * cell.w * S || part.size > 0.45 * usual) && lacks(c, p);
    };
    for (let c = at + 1; goesOn(c, 1); c++) out.push(c);
    for (let c = at - 1; goesOn(c, -1); c--) out.unshift(c);
    return out;
  }

  /** The cell in the row above or below that one piece fills too, because a long tail touches the letter there; -1 for none. */
  function stacked(p: Blob, at: number): number {
    for (const [c, { size }] of parts[p.id]) if (c >= 0 && Math.abs(cells[c].row - cells[at].row) === 1 && size > 0.45 * usual && lacks(c, p)) return c;
    return -1;
  }

  /** A dot or an accent near the side of a cell belongs to the letter it is closest to. */
  function nearest(p: Blob, at: number): number {
    const middle = (p.x0 + p.x1) / 2, cell = cells[at], left = middle - X(cell.x), right = X(cell.x + cell.w) - middle, next = left < right ? at - 1 : at + 1;
    if (Math.min(left, right) > 2.5 * S || cells[next]?.row !== cell.row) return at;
    const gap = (c: number) => Math.min(...has[c].map((o) => Math.max(0, o.x0 - p.x1, p.x0 - o.x1)));
    // Alone in its cell it stays, if that is all this character needs. An empty cell that needs no more gets it.
    if (!has[at].length) return maybeDot(cell.ch) || Math.max(p.x1 - p.x0, p.y1 - p.y0) > 1.6 * S || gap(next) > S ? at : next;
    if (!has[next].length) return /[.,'"`·•°‘’‚“”„-]/.test(cells[next].ch) && gap(at) > 1.5 * S ? next : at;
    return gap(next) + S < gap(at) ? next : at;
  }

  /** Cuts a piece between cells, side by side or `across` two rows, along the way with the least ink. */
  function split(p: Blob, joined: number[], across = false) {
    const seams = joined.slice(1).map((c) => seam(ink, label, p, across ? Y(cells[c].y) : X(cells[c].x), 0.3 * (across ? ROW.pitch : cells[c].w) * S, across));
    const halves = joined.map((c, i): Blob => {
      cut.add(c);
      return { id: i ? owner.push(-1) - 1 : p.id, size: 0, x0: w, y0: h, x1: 0, y1: 0 };
    });
    for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0, i = y * w + x; x <= p.x1; x++, i++) {
      if (label[i] !== p.id) continue;
      const q = halves[seams.filter((s) => (across ? y >= s[x - p.x0] : x >= s[y - p.y0])).length];
      label[i] = q.id;
      Object.assign(q, { size: q.size + 1, x0: Math.min(q.x0, x), x1: Math.max(q.x1, x), y0: Math.min(q.y0, y), y1: Math.max(q.y1, y) });
    }
    halves.forEach((q, i) => q.size && give(q, joined[i]));
  }
}

/** Characters that may be nothing but a dot. */
export const maybeDot = (ch: string) => !/^[A-Za-z0-9À-ÖØ-öø-ÿ!#$%&()*+/:;<=>?@[\\\]^_{|}~]$/.test(ch);

/** How much of each piece lies in which cell, and from where to where; cell -1 is the margin. */
type Part = { size: number; x0: number; x1: number };
function partsOf({ w, h }: MapF, label: Int32Array, count: number, cells: Cell[], X: Strokes["X"], Y: Strokes["Y"]): Map<number, Part>[] {
  const out = Array.from({ length: count }, () => new Map<number, Part>()), rows: Int16Array[] = [];
  cells.forEach((cell, c) => {
    // A little way out into the margin still counts.
    const row = (rows[cell.row] ??= new Int16Array(w).fill(-1)), last = cells[c + 1]?.row !== cell.row;
    row.fill(c, Math.max(0, Math.round(X(cell.x - (cell.x ? 0 : 3)))), Math.min(w, Math.round(X(cell.x + cell.w + (last ? 3 : 0)))));
  });
  for (let y = 0; y < h; y++) {
    const row = rows[Math.min(rows.length - 1, Math.max(0, Math.floor((y - Y(ROW.first)) / (Y(ROW.pitch) - Y(0)))))];
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const id = label[i], x0 = x;
      if (!id || id >= count) continue;
      for (; x + 1 < w && label[i + 1] === id && row[x + 1] === row[x0]; x++) i++;
      const part = out[id].get(row[x0]);
      if (!part) out[id].set(row[x0], { size: x - x0 + 1, x0, x1: x });
      else {
        part.size += x - x0 + 1;
        part.x0 = Math.min(part.x0, x0);
        part.x1 = Math.max(part.x1, x);
      }
    }
  }
  return out;
}

/**
 * The way through a piece that crosses the least ink, near the side of a cell: from top to bottom, one x for each row of
 * the piece, or `across` it from left to right, one y for each column.
 */
function seam(ink: MapF, label: Int32Array, p: Blob, side: number, reach: number, across: boolean): Int32Array {
  const [low, high, start, end, down, right] = across ? [p.y0, p.y1, p.x0, p.x1, 1, ink.w] : [p.x0, p.x1, p.y0, p.y1, ink.w, 1];
  const x0 = Math.max(low, Math.round(side - reach)), w = Math.min(high, Math.round(side + reach)) - x0 + 1, h = end - start + 1, cost = new Float32Array(w * h), out = new Int32Array(h);
  const best = (row: number, c: number) => [c, c - 1, c + 1].filter((k) => k >= 0 && k < w).reduce((a, b) => (cost[row + b] < cost[row + a] ? b : a));
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const i = (start + r) * down + (x0 + c) * right, from = r ? best((r - 1) * w, c) : c;
    cost[r * w + c] = (r ? cost[(r - 1) * w + from] : 0) + (from === c ? 0 : 0.05) + (label[i] === p.id ? 0.2 + ink.d[i] : 0) + Math.abs(x0 + c - side) * 0.0003;
  }
  let c = 0;
  for (let k = 1; k < w; k++) if (cost[(h - 1) * w + k] < cost[(h - 1) * w + c]) c = k;
  for (let r = h - 1; r >= 0; r--) {
    out[r] = x0 + c;
    if (r) c = best((r - 1) * w, c);
  }
  return out;
}
