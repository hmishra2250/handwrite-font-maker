import { describe, expect, it } from "vitest";
import { crosses, inkToOutline, outlineToSvg, pointAt } from "@/lib/font/outline";
import { strokesToInk } from "@/lib/pen";
import type { Ink, Outline, Ring, Vec } from "@/lib/types";

const circle = (r: number, points: number, noise = 0): Ring =>
  Array.from({ length: points }, (_, i) => {
    const a = (i / points) * 2 * Math.PI, k = r + noise * Math.sin(i * 2.399) * Math.cos(i * 5.1);
    return [300 + k * Math.cos(a), 300 + k * Math.sin(a)];
  });
const dense = (o: Outline) => o.flat().flatMap((c) => Array.from({ length: 20 }, (_, i) => pointAt(c, i / 20)));
const awayFrom = (p: Vec, ring: Ring) => Math.min(...ring.map((a, i) => {
  const b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}));
/** A looping stroke, much like an "a", with crossings, corners and round ends. */
const loop = (): Ink => strokesToInk([Array.from({ length: 60 }, (_, i): Vec => [250 + 200 * Math.cos(i / 9), 220 + 200 * Math.sin(i / 9)]), [[440, 430], [450, 200], [470, 20], [560, 40]]], 60).ink;

describe("inkToOutline", () => {
  it("draws a round dot with four curves that meet at its extremes", () => {
    const [curves, ...rest] = inkToOutline([circle(60, 60)]);
    expect(rest).toHaveLength(0);
    expect(curves).toHaveLength(4);
    for (const [start, handle] of curves) expect(Math.min(Math.abs(start[0] - handle[0]), Math.abs(start[1] - handle[1]))).toBeLessThan(1e-9);
    for (const p of dense([curves])) expect(Math.abs(Math.hypot(p[0] - 300, p[1] - 300) - 60)).toBeLessThan(0.4);
  });

  it("keeps the corners of a square sharp and its sides straight", () => {
    const square: Ring = [[0, 0], [400, 0], [400, 400], [0, 400]], outline = inkToOutline([square]);
    for (const corner of square) expect(Math.min(...outline[0].map(([p]) => Math.hypot(p[0] - corner[0], p[1] - corner[1])))).toBeLessThan(0.1);
    for (const p of dense(outline)) expect(awayFrom(p, square)).toBeLessThan(0.1);
  });

  it("stays within about a unit of real ink and joins every curve to the next", () => {
    const ink = loop(), outline = inkToOutline(ink), misses = dense(outline).map((p) => Math.min(...ink.map((r) => awayFrom(p, r))));
    expect(outline).toHaveLength(ink.length);
    expect(Math.max(...misses)).toBeLessThan(1.6);
    for (const curves of outline) curves.forEach((c, i) => expect(curves[(i + 1) % curves.length][0]).toEqual(c[3]));
    expect(outline.flat().length).toBeLessThan(60);
  });

  it("calms the grain of a photo instead of copying it", () => {
    const outline = inkToOutline([circle(200, 210, 1.5)]);
    expect(outline[0].length).toBeLessThan(12);
    for (const p of dense(outline)) expect(Math.abs(Math.hypot(p[0] - 300, p[1] - 300) - 200)).toBeLessThan(1.5);
  });

  it("keeps outer edges anticlockwise and holes clockwise", () => {
    const area = (o: Vec[]) => o.reduce((s, p, i) => { const q = o[(i + 1) % o.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    const [outer, hole] = inkToOutline([circle(200, 200), circle(120, 120).reverse()]);
    expect(area(dense([outer]))).toBeGreaterThan(0);
    expect(area(dense([hole]))).toBeLessThan(0);
  });

  it("leaves two edges apart that run close together", () => {
    const wave = (y: number): Ring => Array.from({ length: 101 }, (_, i): Vec => [i * 6, y + 25 * Math.sin(i / 6)]);
    const ink: Ink = [[...wave(0), ...wave(60).reverse()], [...wave(63), ...wave(120).reverse()]];
    expect(crosses(inkToOutline(ink))).toBe(false);
  });

  it("copes with specks, repeated points and nothing at all", () => {
    expect(inkToOutline([])).toEqual([]);
    expect(inkToOutline([[], [[5, 5]], [[5, 5], [5, 5], [6, 5]]])).toEqual([]);
    const doubled = circle(5, 24).flatMap((p): Vec[] => [p, p]);
    for (const p of dense(inkToOutline([doubled]))) expect(Math.abs(Math.hypot(p[0] - 300, p[1] - 300) - 5)).toBeLessThan(0.6);
  });
});

it("writes path data with y down", () => {
  expect(outlineToSvg([[[[0, 0], [0, 10], [10, 20.04], [30, 20]], [[30, 20], [20, 10], [10, 0], [0, 0]]]])).toBe("M0 0C0 -10 10 -20 30 -20C20 -10 10 0 0 0Z");
});
