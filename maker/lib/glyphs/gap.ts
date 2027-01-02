import { clamp } from "../pen/geom";
import type { Ink } from "../types";
import type { Lines } from "./neat";

/** How far the ink stands back from the left and the right end of a box, in bands from low to high. */
export type Sides = { left: Float64Array; right: Float64Array };

const BAND = 20, LOW = -800, BANDS = 99, FAR = 1e5;
/** The even look of a line is judged from this band up. Tails hang below it: they may pass under a neighbour. */
const FOOT = 35;

/** The sides of some ink, leaned over first, in a box that starts at `x` and is `w` wide. Ink outside the box gives negative numbers. */
export function sidesOf(ink: Ink, lean: number, x: number, w: number): Sides {
  const left = new Float64Array(BANDS).fill(FAR), right = new Float64Array(BANDS).fill(FAR);
  for (const ring of ink) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    let y0 = ring[j][1], y1 = ring[i][1], x0 = ring[j][0] + y0 * lean - x, x1 = ring[i][0] + y1 * lean - x;
    if (y0 > y1) { const [a, b] = [x0, y0]; x0 = x1; y0 = y1; x1 = a; y1 = b; }
    const run = y1 > y0 ? (x1 - x0) / (y1 - y0) : 0;
    for (let b = Math.max(0, Math.floor((y0 - LOW) / BAND)), end = Math.min(BANDS - 1, Math.floor((y1 - LOW) / BAND)); b <= end; b++) {
      const lo = LOW + b * BAND, p = lo > y0 ? x0 + run * (lo - y0) : x0, q = lo + BAND < y1 ? x0 + run * (lo + BAND - y0) : x1;
      left[b] = Math.min(left[b], p, q);
      right[b] = Math.min(right[b], w - p, w - q);
    }
  }
  return { left, right };
}

/** The same side as seen from a point `r` away in any direction, so that ink just above or below counts as near too. */
export function widen(side: Float64Array, r = REACH): Float64Array {
  const out = side.slice();
  for (let k = 1; k * BAND < r; k++) {
    const back = r - Math.sqrt(r * r - (k * BAND) ** 2);
    for (let b = 0; b < BANDS; b++) {
      if (b >= k && side[b - k] + back < out[b]) out[b] = side[b - k] + back;
      if (b + k < BANDS && side[b + k] + back < out[b]) out[b] = side[b + k] + back;
    }
  }
  return out;
}

/** A side as the eye follows it along the line: widened, and without the tails. */
export const standing = (side: Float64Array): Float64Array => widen(side.map((v, b) => (b < FOOT ? FAR : v)));

/**
 * The gap between two boxes at which their ink comes no nearer than `apart` in any direction. `bubble` is the right side
 * of the first, widened by `apart`; `left` is the left side of the second. Minus infinity when they pass each other freely.
 * `part`: only what stands on the line, or only the tails below it.
 */
export function closest(bubble: Float64Array, left: Float64Array, apart: number, part?: "standing" | "tails"): number {
  let room = FAR;
  for (let b = part === "standing" ? FOOT : 0, end = part === "tails" ? FOOT : BANDS; b < end; b++) { const white = bubble[b] + left[b]; if (white < room) room = white; }
  return room > FAR / 2 ? -Infinity : apart - room;
}

/**
 * These numbers were fitted to eighteen fonts that professionals spaced. Letters look evenly set when the sum of
 * 1 / white over the heights where both have ink is the same, ink up to REACH above or below counting too. Where a
 * letter would slip far under another, as in To or r., professionals go only part of the way.
 */
const REACH = 220, SHORT = 1.1, SNUG = 20, TUCK = 0.65;

const insets = new WeakMap<Float64Array, number>();
/** How far what stands on the line begins inside the box. */
function inset(side: Float64Array): number {
  let least = insets.get(side);
  if (least === undefined) {
    least = Math.min(...side.subarray(FOOT));
    insets.set(side, (least = least < FAR ? least : 0));
  }
  return least;
}

/** Finds the gap between two boxes at which letters look as far apart as two straight stems `even` apart. Takes sides from `standing`. */
export function gapFinder(lines: Lines, even: number): (right: Float64Array, left: Float64Array) => number {
  const stem = standing(Float64Array.from({ length: BANDS }, (_, b) => { const y = LOW + (b + 0.5) * BAND; return y > lines.base && y < lines.x ? 0 : FAR; }));
  let bands = 0;
  /** How much further apart the letters should go when they are `g` apart, with `goal` as the wanted sum for each number of bands. */
  const step = (right: Float64Array, left: Float64Array, g: number, goal: Float64Array | null) => {
    let sum = 0, steep = 0;
    bands = 0;
    // The widened sides change slowly, so every second band is enough.
    for (let b = FOOT; b < BANDS; b += 2) {
      const white = right[b] + left[b];
      if (white >= FAR) continue;
      const d = 1 / Math.max(6, g + white);
      bands++;
      sum += d;
      steep += d * d;
    }
    return goal ? ((sum * sum) / steep) * (1 / goal[bands] - 1 / sum) : sum;
  };
  const usual = step(stem, stem, even, null), some = bands, goal = Float64Array.from({ length: BANDS }, (_, n) => usual * (n / some) ** SHORT);
  return (right, left) => {
    let g = even;
    for (let round = 0; round < 3; round++) {
      const by = step(right, left, g, goal);
      if (!bands) return even;
      g = clamp(g + clamp(by, -200, 200), -500, 500);
    }
    // Measured between what stands on the line: a tail that reaches far to the left is no reason to keep the letter away.
    const off = inset(right) + inset(left), snug = g + off;
    return snug < SNUG ? SNUG + (snug - SNUG) * TUCK - off : g;
  };
}
