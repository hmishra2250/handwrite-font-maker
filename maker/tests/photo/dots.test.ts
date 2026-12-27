import { describe, expect, it } from "vitest";
import { findDots, removeDots } from "@/lib/photo/dots";
import { findRules } from "@/lib/photo/ink";
import { mapF, type MapF } from "@/lib/photo/raster";

const W = 1100, H = 700, SIZE = 46, NOISE = 0.01;
const random = (s = 7) => () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
/** Ink on ink: both darken the paper, one after the other. */
const spot = (m: MapF, x: number, y: number, r: number, dark: number) => {
  for (let v = Math.floor(y - r - 2); v <= y + r + 2; v++) for (let u = Math.floor(x - r - 2); u <= x + r + 2; u++) {
    if (u < 0 || v < 0 || u >= m.w || v >= m.h) continue;
    const a = dark * Math.max(0, Math.min(1, r + 0.5 - Math.hypot(u - x, v - y)));
    m.d[v * m.w + u] = 1 - (1 - m.d[v * m.w + u]) * (1 - a);
  }
};
const paper = () => {
  const m = mapF(W, H), rnd = random();
  for (let i = 0; i < m.d.length; i++) m.d[i] = 0.001 + 0.02 * rnd();
  return m;
};
/** Where the dots of the paper are, seen a little from the side. */
const places = Array.from({ length: 13 * 21 }, (_, k) => [k % 21, Math.floor(k / 21)]).map(([i, j]) => [30 + 51 * i + 0.12 * i * j, 26 + 52 * j - 0.15 * i * j + 0.8 * i]);
/** Upright strokes, 40 high, some with a dot over them. */
const strokes = Array.from({ length: 40 }, (_, k) => [62 + 47 * (k % 20) + 7 * (k % 3), 200 + 130 * Math.floor(k / 20)]);
const write = (m: MapF, dark = 0.4) => {
  for (const [x, y] of strokes) {
    for (let v = 0; v < 40; v++) for (let u = 0; u < 4; u++) m.d[(y + v) * W + x + u] = 1 - (1 - m.d[(y + v) * W + x + u]) * (1 - dark);
    spot(m, x + 2, y - 14, 3, dark);
  }
};
const at = (m: MapF, x: number, y: number) => {
  let most = 0;
  for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) most = Math.max(most, m.d[Math.round(y + v) * W + Math.round(x + u)] ?? 0);
  return most;
};
const lone = places.filter(([x, y]) => strokes.every(([a, b]) => Math.abs(a - x) > 16 || y < b - 30 || y > b + 54) && x > 12 && y > 12 && x < W - 12 && y < H - 12);

describe("dotted paper", () => {
  it("loses its dots and keeps the writing whole, also where a stroke covers a dot", () => {
    const m = paper();
    for (const [x, y] of places) spot(m, x, y, 2.4, 0.35);
    write(m);
    const grid = findDots(m, NOISE, SIZE);
    expect(grid).not.toBeNull();
    removeDots(m, grid!, SIZE);
    expect(lone.length).toBeGreaterThan(100);
    expect(Math.max(...lone.map(([x, y]) => at(m, x, y)))).toBeLessThan(0.12);
    for (const [x, y] of strokes) {
      for (let v = 2; v < 38; v++) expect(m.d[(y + v) * W + x + 1]).toBeGreaterThan(0.25);
      expect(at(m, x + 2, y - 14)).toBeGreaterThan(0.25);
    }
  });
  it("is found when a third of the dots are too faint to see", () => {
    const m = paper(), rnd = random(3);
    for (const [x, y] of places) if (rnd() > 0.33) spot(m, x, y, 2.4, 0.35);
    write(m);
    expect(findDots(m, NOISE, SIZE)).not.toBeNull();
  });
  it("is not seen in plain writing with many full stops and dots over letters", () => {
    const m = paper(), rnd = random(11);
    write(m);
    for (let k = 0; k < 140; k++) spot(m, 40 + 1000 * rnd(), 40 + 600 * rnd(), 2.6, 0.5);
    expect(findDots(m, NOISE, SIZE)).toBeNull();
    // Even a row of dots, as before a page number, is no dotted paper.
    const row = paper();
    write(row);
    for (let k = 0; k < 60; k++) spot(row, 40 + 17 * k, 620, 2.6, 0.5);
    expect(findDots(row, NOISE, SIZE)).toBeNull();
  });
});

describe("thick printed lines, as in a small photo that was enlarged", () => {
  const m = paper(), ys = [90, 210, 330, 450, 570];
  for (const y of ys) for (let v = -9; v <= 9; v++) for (let x = 0; x < W; x++) m.d[(y + v) * W + x] += 0.2 * Math.exp(-((v / 5.5) ** 2));
  it("are only found when thick lines are expected", () => {
    expect(findRules(m, NOISE)).toHaveLength(0);
    expect(findRules(m, NOISE, 16).map((r) => Math.round(r.at[4].y)).sort((a, b) => a - b).map((y, i) => Math.abs(y - ys[i]) <= 1)).toEqual(ys.map(() => true));
  });
});
