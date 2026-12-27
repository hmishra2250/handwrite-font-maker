import { describe, expect, it } from "vitest";
import { strokesOf } from "@/lib/photo/frame";
import { mapF } from "@/lib/photo/raster";

/** Upright strokes 6 wide with soft edges, as dark as `dark` says at each height. */
function strokes(dark: (y: number, k: number) => number, count = 12) {
  const ink = mapF(40 + count * 40, 120);
  for (let k = 0; k < count; k++) for (let y = 20; y < 100; y++) for (let x = -1; x <= 6; x++) ink.d[y * ink.w + 30 + k * 40 + x] = dark(y, k) * (x < 0 || x > 5 ? 0.4 : 1);
  return ink;
}
const NOISE = 0.012, inkAt = (on: { w: number; d: Uint8Array }, k: number, y: number) => Array.from({ length: 20 }, (_, i) => on.d[y * on.w + 23 + k * 40 + i]).reduce((n, v) => n + v, 0);

describe("a pencil stroke that gets faint", () => {
  it("goes on, no wider than where it is dark", () => {
    const { on } = strokesOf(strokes((y) => Math.max(0.12, Math.min(0.6, 0.12 + 0.024 * (Math.abs(y - 60) - 4)))), NOISE, 6);
    for (let k = 0; k < 12; k++) for (let y = 25; y < 95; y++) expect(inkAt(on, k, y)).toBeGreaterThanOrEqual(4);
    expect(inkAt(on, 3, 60)).toBeLessThanOrEqual(inkAt(on, 3, 30));
  });
  it("does not make ink of something just as faint that hangs on to nothing", () => {
    const { on } = strokesOf(strokes((_, k) => (k === 5 ? 0.13 : 0.6)), NOISE, 6);
    expect(inkAt(on, 5, 60)).toBe(0);
    expect(inkAt(on, 4, 60)).toBeGreaterThan(4);
  });
  it("can be left out for a page that reads better without", () => {
    const { on } = strokesOf(strokes((y) => Math.max(0.12, Math.min(0.6, 0.12 + 0.024 * (Math.abs(y - 60) - 4)))), NOISE, 6, 1);
    expect(inkAt(on, 3, 60)).toBe(0);
    expect(inkAt(on, 3, 30)).toBeGreaterThan(4);
  });
  it("changes nothing about a dark pen", () => {
    const { on } = strokesOf(strokes(() => 0.6), NOISE, 6);
    for (let y = 25; y < 95; y++) expect(inkAt(on, 2, y)).toBe(6);
  });
});
