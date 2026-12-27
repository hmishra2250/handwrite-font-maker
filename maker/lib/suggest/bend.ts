import type { Cloud } from "./stretch";

/**
 * Bends a letter until it lies on some ink of the same shape. Every point of either looks for its nearest partner in the
 * other, and the pulls are averaged along the path of the pen, over a long way first and a shorter one later. So the
 * letter bends as a whole and does not kink. `gap` is the mean distance that is left.
 */
export function bend(letter: Cloud, stroke: Uint8Array, ink: Cloud, reaches = [9, 6, 4, 3]): { at: Cloud; gap: number } {
  const n = stroke.length, m = ink.length / 2, at = letter.slice();
  for (let round = 0; ; round++) {
    const pull = new Float64Array(2 * n), weight = new Float64Array(n), low = new Float64Array(n).fill(Infinity), near = new Int32Array(n);
    const add = (i: number, j: number, much: number) => {
      pull[2 * i] += much * (ink[2 * j] - at[2 * i]);
      pull[2 * i + 1] += much * (ink[2 * j + 1] - at[2 * i + 1]);
      weight[i] += much;
    };
    let gap = 0;
    for (let j = 0; j < m; j++) {
      let best = 0, least = Infinity;
      for (let i = 0; i < n; i++) {
        const d = (at[2 * i] - ink[2 * j]) ** 2 + (at[2 * i + 1] - ink[2 * j + 1]) ** 2;
        if (d < least) [least, best] = [d, i];
        if (d < low[i]) [low[i], near[i]] = [d, j];
      }
      gap += Math.sqrt(least) / m / 2;
      add(best, j, n / m);
    }
    for (let i = 0; i < n; i++) {
      gap += Math.sqrt(low[i]) / n / 2;
      add(i, near[i], 1);
    }
    if (round === reaches.length) return { at, gap };
    const reach = reaches[round], from = at.slice();
    for (let i = 0; i < n; i++) {
      let x = 0, y = 0, sum = 0;
      for (let k = Math.max(0, i - 2 * reach); k <= Math.min(n - 1, i + 2 * reach); k++) if (stroke[k] === stroke[i]) {
        const f = Math.exp(-(((k - i) / reach) ** 2));
        x += f * pull[2 * k];
        y += f * pull[2 * k + 1];
        sum += f * weight[k];
      }
      at[2 * i] = from[2 * i] + x / sum;
      at[2 * i + 1] = from[2 * i + 1] + y / sum;
    }
  }
}
