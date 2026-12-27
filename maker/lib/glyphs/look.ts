import { bounds } from "../pen/geom";
import type { Ink } from "../types";

const SIZE = 14;

/** A small blurred picture of a letter, scaled so that its longer side fills it. For comparing shapes, not for showing. */
export function look(ink: Ink): Float64Array {
  const { x, y, w, h } = bounds(ink), k = (SIZE - 4) / Math.max(w, h, 1), left = (SIZE - w * k) / 2, low = (SIZE - h * k) / 2, rows = SIZE * 3;
  let cells = new Float64Array(SIZE * SIZE);
  const cross: number[][] = Array.from({ length: rows }, () => []);
  for (const r of ink) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    let x0 = left + (r[j][0] - x) * k, y0 = (low + (r[j][1] - y) * k) * 3, x1 = left + (r[i][0] - x) * k, y1 = (low + (r[i][1] - y) * k) * 3;
    if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0];
    for (let row = Math.max(0, Math.ceil(y0 - 0.5)); row + 0.5 < y1 && row < rows; row++) cross[row].push(x0 + ((x1 - x0) * (row + 0.5 - y0)) / (y1 - y0));
  }
  cross.forEach((xs, row) => {
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) for (let c = Math.floor(xs[i]); c <= xs[i + 1] && c < SIZE; c++) cells[Math.floor(row / 3) * SIZE + c] += Math.min(c + 1, xs[i + 1]) - Math.max(c, xs[i]);
  });
  for (let round = 0; round < 3; round++) for (const step of [1, SIZE]) cells = cells.map((v, i) => (2 * v + (cells[i - step] ?? 0) + (cells[i + step] ?? 0)) / 4);
  const size = Math.hypot(...cells) || 1;
  return cells.map((v) => v / size);
}
/** 1 for the same shape, 0 for shapes that share no ink. */
export const likeness = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0);
