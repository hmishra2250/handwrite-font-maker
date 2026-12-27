import { NOT_A_LETTER } from "./classes";
import { tilt, usualHeight, type FirstLook } from "./frame";
import { CELLS, crop, CROP, MEASURES, type Piece, type Pieces } from "./pieces";
import type { Mat } from "./raster";
import type { Reader } from "./reader";

/** Separate pieces of writing that are looked at, at most. */
const LOOKS = 90;

/**
 * Which way is up? Phones held flat over a table often get it wrong. Gives the quarters by which the picture must be
 * turned clockwise. The lines of writing tell lying from standing pictures (right on all of 238 scanned letters), the
 * letters themselves tell up from down. In joined-up writing those can be wrong (for 10 of the 238), so when the text does
 * not fit, the other way up deserves a try as well.
 */
export function whichWay({ rough, low }: FirstLook, reader: Reader): number {
  if (!rough || rough.list.length < 3) return 0;
  const { label, list, pen } = rough, points: [number, number][] = [];
  for (const b of list) for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (label[y * low.w + x] === b.id && (x + y) % 2 === 0) points.push([x, y]);
  const tall = usualHeight(list.map((b) => b.y1 - b.y0 + 1)), wide = usualHeight(list.map((b) => b.x1 - b.x0 + 1));
  // One measure for both directions. Joined-up words are wide pieces, and measured by their own width they seemed to stand in columns.
  const both = Math.sqrt(tall * wide), side = tilt(points, both).energy < tilt(points.map(([x, y]) => [y, x]), both).energy ? 1 : 0, size = side ? wide : tall;

  const p = { map: label, w: low.w, h: low.h, list: [] as Piece[] } as unknown as Pieces;
  for (const b of list) p.list[b.id - 1] = b as unknown as Piece;
  const big = list.filter((b) => Math.max(b.x1 - b.x0, b.y1 - b.y0) + 1 > 0.6 * size), n = Math.min(LOOKS, big.length), one = new Float32Array(CELLS), pictures = new Float32Array(2 * n * CELLS), measures = new Float32Array(2 * n * MEASURES);
  for (let i = 0; i < n; i++) {
    const [h, w] = crop(p, [big[Math.floor((i * big.length) / n)].id], pen, size, undefined, one);
    for (const way of [0, 1]) {
      const at = (way * n + i) * CELLS, turn = side + 2 * way;
      measures.set([side ? w : h, side ? h : w, pen / size, 0], (way * n + i) * MEASURES);
      for (let y = 0; y < CROP; y++) for (let x = 0; x < CROP; x++) {
        const [u, v] = [[x, y], [y, CROP - 1 - x], [CROP - 1 - x, CROP - 1 - y], [CROP - 1 - y, x]][turn], from = (v * CROP + u) * 2;
        pictures[at + (y * CROP + x) * 2] = one[from], pictures[at + (y * CROP + x) * 2 + 1] = one[from + 1];
      }
    }
  }
  const y = reader.read(pictures, measures, 2 * n), [up, down] = [0, 1].map((way) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Math.max(...y.subarray((way * n + i) * reader.answers, (way * n + i) * reader.answers + NOT_A_LETTER));
    return sum;
  });
  // Most pictures are the right way up, so that one goes first when it is close.
  return side + (down > up * (side ? 1 : 1.1) ? 2 : 0);
}

/** The picture turned clockwise by quarters, 4 bytes a pixel, and the way back: from its pixels to those of the picture it was made from. */
export function turned(rgba: ArrayLike<number>, w: number, h: number, turn: number): { data: ArrayLike<number>; w: number; h: number; back: Mat } {
  if (!turn) return { data: rgba, w, h, back: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const W = turn === 2 ? w : h, H = turn === 2 ? h : w, data = new Uint8Array(w * h * 4);
  for (let y = 0, to = 0; y < H; y++) for (let x = 0; x < W; x++, to += 4) {
    const from = (turn === 1 ? (h - 1 - x) * w + y : turn === 2 ? (h - 1 - y) * w + w - 1 - x : x * w + w - 1 - y) * 4;
    data[to] = rgba[from], data[to + 1] = rgba[from + 1], data[to + 2] = rgba[from + 2], data[to + 3] = rgba[from + 3];
  }
  return { data, w: W, h: H, back: turn === 1 ? [0, 1, 0, -1, 0, h, 0, 0, 1] : turn === 2 ? [-1, 0, w, 0, -1, h, 0, 0, 1] : [0, -1, w, 1, 0, 0, 0, 0, 1] };
}
