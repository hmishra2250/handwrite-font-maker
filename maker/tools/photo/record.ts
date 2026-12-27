// Turns pieces of which it is known whose they are into examples for the letter reader.
// An example is 32 × 32 bytes (own ink in the upper four bits, ink around it in the lower four), its answer, four measures and how whole it is (0 to 255).
import { writeSync } from "node:fs";
import { NOT_A_LETTER } from "@/lib/photo/classes";
import { CELLS, crop, type Pieces } from "@/lib/photo/pieces";

/** For each piece how much of its ink belongs to which letter (-1 when nobody knows), the ink of each letter in all, and which character it is. */
export type Owners = { share: Map<number, number>[]; total: ArrayLike<number>; cls: (letter: number) => number };
export type Tally = { letters: number; not: number };
const picture = new Float32Array(CELLS), record = new Uint8Array(CELLS / 2 + 6);

/** Writes every run of up to six pieces that is a letter, nearly a letter, or some of the many that are none. Returns the letters that a run gives whole. */
export function emit(pieces: Pieces, { share, total, cls }: Owners, pen: number, size: number, widest: number, rnd: () => number, fd: number, tally: Tally): Set<number> {
  const found = new Set<number>(), n = pieces.list.length;
  for (let i = 1; i <= n; i++) {
    const sum = new Map<number, number>();
    let all = 0, left = Infinity, right = -Infinity;
    for (let j = i; j <= Math.min(n, i + 5) && pieces.list[j - 1].line === pieces.list[i - 1].line; j++) {
      const q = pieces.list[j - 1];
      left = Math.min(left, q.x0);
      right = Math.max(right, q.x1);
      if (right - left > widest) break;
      for (const [o, c] of share[j - 1]) {
        sum.set(o, (sum.get(o) ?? 0) + c);
        all += c;
      }
      // Nothing can be said about ink nobody knows.
      if ((sum.get(-1) ?? 0) > 0.03 * all) break;
      let o = -1, most = 0;
      for (const [k, c] of sum) if (c > most) [most, o] = [c, k];
      if (o < 0) continue;
      const whole = most / total[o], pure = most / all;
      // Cuts are rarely perfect: a little missing or a little too much still is that letter, only less surely so.
      let good = Math.max(0, Math.min(1, (Math.min(whole, pure + 0.02) - 0.7) / 0.23));
      // However little ink they are, a neighbour's dot or comma must not come along, and an i needs its own dot.
      if (good) for (const [k, c] of sum) if (k !== o && c / total[k] > 0.6) good = Math.min(good, 0.25);
      if (good && whole < 0.985) for (let k = Math.max(1, i - 4); k <= Math.min(n, j + 4); k++) if (k < i || k > j) {
        const c = share[k - 1].get(o) ?? 0;
        if (c > 0.6 * pieces.list[k - 1].size && c > 0.45 * pen * pen) good = Math.min(good, 0.5);
      }
      if (!good && rnd() > 0.4) continue;
      const label = good ? cls(o) : NOT_A_LETTER;
      if (label === NOT_A_LETTER) tally.not++;
      else if (good > 0.95 && !found.has(o)) {
        found.add(o);
        tally.letters++;
      }
      const m = crop(pieces, Array.from({ length: j - i + 1 }, (_, k) => i + k), pen, size, pieces.middles[pieces.list[i - 1].line], picture);
      for (let k = 0; k < CELLS / 2; k++) record[k] = (Math.round(picture[2 * k] * 15) << 4) | Math.round(picture[2 * k + 1] * 15);
      record[CELLS / 2] = label;
      m.forEach((v, k) => (record[CELLS / 2 + 1 + k] = Math.max(0, Math.min(255, Math.round((k === 3 ? v + 2 : v) * 64)))));
      record[CELLS / 2 + 5] = Math.round(good * 255);
      writeSync(fd, record);
    }
  }
  return found;
}
