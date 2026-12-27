import { bounds, clamp } from "../pen/geom";
import type { Ink, Vec } from "../types";

/**
 * The centre line of some ink, as loose points in no order. Letters from a photo have no pen path, and comparing
 * centre lines instead of edges means a thick pen and a thin pen can be compared fairly. The ink is painted on a small
 * grid and worn away evenly from all sides until one cell is left (Zhang and Suen's thinning).
 */
export function spine(ink: Ink, pen: number): Vec[] {
  const cell = clamp(pen / 5, 4, 12), box = bounds(ink), w = Math.ceil(box.w / cell) + 4, h = Math.ceil(box.h / cell) + 4;
  const x0 = box.x - 2 * cell, y0 = box.y - 2 * cell, on = new Uint8Array(w * h), cuts: number[][] = Array.from({ length: h }, () => []);
  for (const ring of ink) for (let i = 0, a = ring[ring.length - 1]; i < ring.length; a = ring[i++]) {
    const b = ring[i], ya = (a[1] - y0) / cell - 0.5, yb = (b[1] - y0) / cell - 0.5;
    for (let row = Math.ceil(Math.min(ya, yb)); row < Math.max(ya, yb); row++) cuts[row].push((a[0] + ((row - ya) / (yb - ya)) * (b[0] - a[0]) - x0) / cell);
  }
  const cells: number[] = [];
  cuts.forEach((row, y) => {
    row.sort((a, b) => a - b);
    for (let i = 0; i + 1 < row.length; i += 2) {
      // A stroke thinner than a cell still marks one.
      const from = Math.round(row[i]), to = Math.max(from + 1, Math.round(row[i + 1]));
      for (let x = from; x < to; x++) if (!on[y * w + x]) cells.push(y * w + x);
      on.fill(1, y * w + from, y * w + to);
    }
  });

  // The eight neighbours of a cell, going round from the one above.
  const [n, ne, e, se, s, sw, we, nw] = [w, w + 1, 1, 1 - w, -w, -w - 1, -1, w - 1];
  let left = cells.length;
  for (let pass = 0, idle = 0; idle < 2; pass++) {
    const off: number[] = [];
    for (let k = 0; k < left; k++) {
      const i = cells[k], a = on[i + n], b = on[i + ne], c = on[i + e], d = on[i + se], f = on[i + s], g = on[i + sw], j = on[i + we], m = on[i + nw];
      const count = a + b + c + d + f + g + j + m;
      if (count < 2 || count > 6) continue;
      // How often the way round goes from empty to ink. Only once means taking this cell away cannot break the line.
      const turns = (b & ~a) + (c & ~b) + (d & ~c) + (f & ~d) + (g & ~f) + (j & ~g) + (m & ~j) + (a & ~m);
      // Odd passes wear one corner, even passes the other, so the line stays in the middle.
      if (turns === 1 && (pass % 2 ? !(a & c & j) && !(a & f & j) : !(a & c & f) && !(c & f & j))) off.push(i);
    }
    for (const i of off) on[i] = 0;
    idle = off.length ? 0 : idle + 1;
    let kept = 0;
    for (let k = 0; k < left; k++) if (on[cells[k]]) cells[kept++] = cells[k];
    left = kept;
  }
  // Averaging with the neighbours takes the stairs out of slanted lines.
  const near = [0, n, ne, e, se, s, sw, we, nw];
  return cells.slice(0, left).map((i): Vec => {
    let x = 0, y = 0, sum = 0;
    for (const d of near) if (on[i + d]) {
      x += (i + d) % w;
      y += Math.floor((i + d) / w);
      sum++;
    }
    return [x0 + (x / sum + 0.5) * cell, y0 + (y / sum + 0.5) * cell];
  });
}
