import { zoneOf, type Spread } from "./styles";

/** Capitals that are their small letter written larger. */
export const TWINS = "ckopsuvwxz";
const twins = (a: string, b: string) => a !== b && a.toLowerCase() === b.toLowerCase() && TWINS.includes(a.toLowerCase());

/** Solves A·x = b for a symmetric matrix with a heavy diagonal, by elimination. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length, m = A.map((row, i) => [...row, b[i]]), x = Array<number>(n).fill(0);
  for (let c = 0; c < n; c++) for (let r = c + 1; r < n; r++) {
    const f = m[r][c] / m[c][c];
    if (f) for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
  }
  for (let r = n - 1; r >= 0; r--) {
    let rest = m[r][n];
    for (let k = r + 1; k < n; k++) rest -= m[r][k] * x[k];
    x[r] = rest / m[r][r];
  }
  return x;
}

/**
 * The most likely value for letters nobody has seen, from the values of known ones (kriging, or Gaussian process
 * regression). `off` is how far a letter is from the usual, `count` how many writings that is the average of. Letters of
 * the same zone and twins say most; with few or uneven letters the answer stays closer to the usual, which is 0.
 */
export function guess(known: { ch: string; off: number; count: number }[], wanted: string[], s: Spread): number[] {
  const shared = (a: string, b: string) => s.zones[zoneOf(a)][zoneOf(b)] + (a === b ? s.letter : twins(a, b) ? s.twin : 0);
  const say = solve(known.map((a) => known.map((b) => shared(a.ch, b.ch) + (a === b ? s.repeat / a.count : 0))), known.map((k) => k.off));
  return wanted.map((ch) => known.reduce((sum, k, i) => sum + say[i] * shared(ch, k.ch), 0));
}
