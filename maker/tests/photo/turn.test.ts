import { expect, test } from "vitest";
import { firstLook } from "@/lib/photo/frame";
import type { Reader } from "@/lib/photo/reader";
import { turned, whichWay } from "@/lib/photo/turn";

/** Says the same about every picture, so that only the lines of writing decide. */
const blind = { answers: 200, read: (_p: Float32Array, _m: Float32Array, n: number) => new Float32Array(n * 200).fill(0.01) } as unknown as Reader;

/** Rows of joined-up words: long wavy strokes with loops up and down, on crowded rows that climb and sway. */
function joinedUp(w = 1200, h = 700) {
  const rgba = new Uint8Array(w * h * 4).fill(255);
  const dot = (x: number, y: number) => { for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const at = (Math.round(y + v) * w + Math.round(x + u)) * 4; rgba[at] = rgba[at + 1] = rgba[at + 2] = 40; } };
  for (let row = 0; row < 9; row++) for (let x = 60 + row * 7, word = row; x < 1000; word++) {
    const long = 190 + ((word * 67) % 130);
    for (let t = 0; t < long && x + t < 1140; t += 0.25) dot(x + t, 120 + row * 62 - (x + t) * 0.06 + (t % 70 < 24 ? 26 : 13) * Math.sin(t / 4) + 5 * Math.sin((x + t) / 90 + row));
    x += long + 40;
  }
  return { rgba, w, h };
}

test("joined-up words are not taken for columns", () => {
  const { rgba, w, h } = joinedUp();
  for (const t of [0, 1, 2, 3]) {
    const p = turned(rgba, w, h, t);
    expect(whichWay(firstLook(p.data, p.w, p.h), blind) % 2, `turned by ${t}`).toBe(t % 2);
  }
});
