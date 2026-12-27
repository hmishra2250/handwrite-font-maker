import { bounds, clamp, resample } from "@/lib/pen/geom";
import type { Vec } from "@/lib/types";

/** A letter prepared for comparing: points along the pen's path, and a map of how far every place around it is from that path. */
export type Shape = { points: Float64Array; midX: number; midY: number; x0: number; y0: number; w: number; h: number; far: Float32Array };

const CELL = 12, ROOM = 260;

/** Squared distances to the nearest marked cell along one line of cells (Felzenszwalb and Huttenlocher's lower envelope). */
function sweep(f: Float64Array, n: number, out: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = 0;
    for (; ; k--) {
      s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]));
      if (s > z[k]) break;
    }
    v[++k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

export function shape(strokes: Vec[][]): Shape {
  const path = strokes.flatMap((s) => resample(s, CELL * 0.75)), box = bounds([path]), x0 = box.x - ROOM, y0 = box.y - ROOM;
  const w = Math.ceil((box.w + 2 * ROOM) / CELL), h = Math.ceil((box.h + 2 * ROOM) / CELL), n = Math.max(w, h);
  const grid = new Float64Array(w * h).fill(1e9), line = new Float64Array(n), out = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (const [x, y] of path) grid[Math.floor((y - y0) / CELL) * w + Math.floor((x - x0) / CELL)] = 0;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = grid[y * w + x];
    sweep(line, h, out, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = out[y];
  }
  const far = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    line.set(grid.subarray(y * w, (y + 1) * w));
    sweep(line, w, out, v, z);
    for (let x = 0; x < w; x++) far[y * w + x] = Math.sqrt(out[x]) * CELL;
  }
  return { points: new Float64Array(path.flat()), midX: box.x + box.w / 2, midY: box.y + box.h / 2, x0, y0, w, h, far };
}

/** Mean distance from the points of one letter, moved by dx and dy, to the path of the other. */
function reach(points: Float64Array, dx: number, dy: number, to: Shape): number {
  let sum = 0;
  for (let i = 0; i < points.length; i += 2) {
    const x = Math.floor((points[i] + dx - to.x0) / CELL), y = Math.floor((points[i + 1] + dy - to.y0) / CELL), cx = clamp(x, 0, to.w - 1), cy = clamp(y, 0, to.h - 1);
    sum += to.far[cy * to.w + cx] + (x === cx && y === cy ? 0 : Math.hypot(x - cx, y - cy) * CELL);
  }
  return sum / (points.length / 2);
}

/**
 * How far apart two writings of a letter are, in font units: the mean gap between their pen lines, both ways, once one
 * has been slid to where it fits best. Sliding up and down is allowed too: these people wrote each letter in a box of its
 * own, so the same person's letters float by about 60 units, which says nothing about their hand.
 */
export function gap(a: Shape, b: Shape): number {
  const at = (dx: number, dy: number) => (reach(a.points, dx, dy, b) + reach(b.points, -dx, -dy, a)) / 2;
  let x = b.midX - a.midX, y = b.midY - a.midY, low = at(x, y);
  for (const step of [36, 18, 9, 9]) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    // Keep going in a direction for as long as it helps.
    for (let g = at(x + dx * step, y + dy * step); g < low; g = at(x + dx * step, y + dy * step)) {
      low = g;
      x += dx * step;
      y += dy * step;
    }
  }
  return low;
}
