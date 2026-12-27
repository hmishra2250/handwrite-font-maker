import { describe, expect, it } from "vitest";
import { findRules, link, type Peak, type Rule } from "@/lib/photo/ink";
import { mapF } from "@/lib/photo/raster";

/** Paper with faint lines right across, and here and there a stroke of a pen. */
function lined(ys: number[], w = 900, h = 1100) {
  const m = mapF(w, h);
  m.d.fill(0.001);
  for (const y of ys) for (let x = 0; x < w; x++) m.d[(y - 1) * w + x] = m.d[(y + 1) * w + x] = 0.07, (m.d[y * w + x] = 0.14);
  for (let i = 0; i < 60; i++) for (let k = 0; k < 26; k++) for (let t = 0; t < 4; t++) m.d[(120 + 53 * (i % 15) + k) * w + 60 + 190 * (i % 4) + 11 * (i % 7) + t] = 0.8;
  return m;
}
const heights = (rules: Rule[]) => rules.map((r) => Math.round(r.at[r.at.length >> 1].y)).sort((a, b) => a - b), even = Array.from({ length: 16 }, (_, i) => 150 + 48 * i);

describe("printed lines", () => {
  it("finds the lines of ruled paper", () => {
    const found = heights(findRules(lined(even), 0.004));
    for (const y of even) expect(found.some((f) => Math.abs(f - y) <= 1)).toBe(true);
    expect(found.length).toBe(even.length);
  });
  it("does not let a smudge take the pieces of a line it meets", () => {
    // Height, darkness and lean in tenths of a pixel per strip, as they were found in a photo: a line falling by 2.7 a strip from 317, and a smudge before it that starts at 303.
    const real = [317, 314, 312, 309, 306, 303, 301, 298, 296, 293, 290, 287, 285, 282, 280, 277, 274, 272, 269], smudge: Record<number, [number, number]> = { 0: [303, 0.03], 2: [304, 0.01] };
    const peak = (strip: number, y: number, dark: number, lean: number): Peak => ({ strip, x: 110 * strip + 55, y, dark, slope: lean / 110, wide: 5 });
    const chains = link(real.map((y, t) => [...(smudge[t] ? [peak(t, ...smudge[t], -0.3)] : []), peak(t, y, 0.35, -2.7)]), 110);
    expect(chains.map((c) => c.map((q) => q.y))).toEqual([real]);
  });
  it("goes on straight where the lower edge of a word is darker than the line", () => {
    // From another photo: strips 13 to 16, where the word "lazy" pulled the line upwards.
    const word: Record<number, [number, number][]> = { 0: [], 13: [[127, 0.49], [129, 0.46]], 14: [[118, 0.13], [120, 0.16], [123, 0.16]], 15: [[122, 0.03]], 16: [[120, 0.37]] };
    const chains = link(Array.from({ length: 18 }, (_, t) => [...(word[t] ?? []).map(([y, dark]) => ({ strip: t, x: t, y, dark, slope: -5 / 110, wide: 5 })), ...(t === 13 ? [] : [{ strip: t, x: t, y: 133, dark: 0.21, slope: t > 12 ? -5 / 110 : 0, wide: 5 }])]), 110);
    expect(chains).toHaveLength(1);
    expect(chains[0].filter((q) => q.strip > 13).map((q) => q.y)).toEqual([133, 133, 133, 133]);
  });
  it("carries a line on beside its neighbours where writing hides it", () => {
    // Lines that bend; the third one lies under a word whose lower edge runs another way.
    const w = 1800, h = 700, bend = (x: number) => 60 * (x / w) ** 2, m = mapF(w, h);
    m.d.fill(0.001);
    for (const y of [80, 180, 280, 380, 480, 580]) for (let x = 0; x < w; x++) for (let t = -1; t <= 1; t++) m.d[Math.round(y + bend(x) + t) * w + x] = t ? 0.1 : 0.2;
    for (let x = 1100; x < w; x++) for (let t = -14; t <= 1; t++) m.d[Math.round(280 + bend(1100) + t) * w + x] = m.d[Math.round(280 + bend(x) + t / 3) * w + x] = 0.5;
    const line = findRules(m, 0.004).filter((r) => Math.abs(r.at[1].y - 280) < 6);
    expect(line).toHaveLength(1);
    for (const q of line[0].at) expect(Math.abs(q.y - 280 - bend(q.x))).toBeLessThan(4);
  });
  it("counts a line only once that cannot be seen in the middle", () => {
    const w = 2200, h = 700, ys = [100, 200, 300, 400, 500, 600], m = mapF(w, h);
    m.d.fill(0.001);
    for (const y of ys) for (let x = 0; x < w; x++) if (y !== 300 || x < 880 || x > 1320) for (let t = -1; t <= 1; t++) m.d[(y + t) * w + x] = t ? 0.15 : 0.3;
    // Twice the same rule would take twice as much off the strokes that cross it.
    expect(heights(findRules(m, 0.004))).toEqual(ys);
  });
  // Two lines close together at the edge of the ruling once sent the search round in circles until the memory was full.
  it.each([6, 8, 10, 12, 15, 20])("comes to an end when the outermost line is a double one, %i pixels apart", (gap) => {
    for (const ys of [[...even, even[15] + gap], [even[0] - gap, ...even]]) expect(findRules(lined(ys), 0.004).length).toBeLessThan(40);
  }, 20000);
});
