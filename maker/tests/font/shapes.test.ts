import { describe, expect, it } from "vitest";
import { pointAt } from "@/lib/font/outline";
import { cubicSides, quadraticSides, type Side } from "@/lib/font/shapes";
import type { Cubic, Vec } from "@/lib/types";

const both = { OTF: cubicSides, TTF: quadraticSides };
/** Places where the edge runs straight back over the way it came. */
const folds = (sides: Side[]) => {
  const ends = sides.map((s) => s.end);
  return ends.filter((b, i) => {
    const a = ends.at(i - 1)!, c = ends[(i + 1) % ends.length], x = b[0] - a[0], y = b[1] - a[1], u = c[0] - b[0], v = c[1] - b[1];
    return x * v === y * u && x * u + y * v < 0;
  });
};

/** Points along one side: a cubic curve in OTF, a run of quadratic ones in TTF. */
const points = (cubic: boolean, from: Vec, handles: Vec[], end: Vec): Vec[] => {
  const middle = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], steps = Array.from({ length: 21 }, (_, i) => i / 20);
  if (cubic) return handles.length ? steps.map((t) => pointAt([from, handles[0], handles[1], end], t)) : [from, end];
  let at = from;
  return handles.flatMap((h, i) => {
    const start = at, to = (at = handles[i + 1] ? middle(h, handles[i + 1], 0.5) : end);
    return steps.map((t) => middle(middle(start, h, t), middle(h, to, t), t));
  });
};

describe.each(Object.entries(both))("edges on whole units (%s)", (_, sidesOf) => {
  it("does not fold where the ink has a ripple too small to see", () => {
    // The foot of a real capital A. Near 32,99 it goes to and fro by less than half a unit.
    const foot: Cubic[] = [
      [[42.63, 104.52], [35.23, 96.26], [34.76, 100.6], [32.45, 98.97]],
      [[32.45, 98.97], [32.96, 101.22], [29.49, 101.56], [36.64, 119.63]],
      [[36.64, 119.63], [60, 180], [80, 240], [100, 300]],
      [[100, 300], [90, 230], [70, 160], [42.63, 104.52]],
    ];
    expect(folds(sidesOf([foot])[0])).toEqual([]);
  });

  it("has a point wherever the edge turns back in x or y", () => {
    // A slanted oval, whose curves meet away from the places where it is widest and tallest.
    const k = 0.5523, quarter: Cubic = [[1, 0], [1, k], [k, 1], [0, 1]], lean = ([x, y]: Vec): Vec => [200 * x + 90 * y, 300 * y];
    const oval = [0, 1, 2, 3].map((n) => quarter.map((p) => { let [x, y] = p; for (let i = 0; i < n; i++) [x, y] = [-y, x]; return lean([x, y]); }) as Cubic);
    // The stem of a real U, which sways by about a unit.
    const stem: Cubic[] = [
      [[141.82, 521.64], [153.23, 521.64], [160.17, 531.09], [160.87, 533.01]],
      [[160.87, 533.01], [163.81, 541.08], [159.96, 562.98], [161.77, 586.2]],
      [[161.77, 586.2], [140, 600], [120, 600], [100, 580]],
      [[100, 580], [100, 540], [120, 521.64], [141.82, 521.64]],
    ];
    for (const ring of [oval, stem]) {
      const sides = sidesOf([ring])[0];
      sides.forEach(({ handles, end }, i) => {
        const from = sides.at(i - 1)!.end, edge = points(sidesOf === cubicSides, from, handles, end);
        for (const axis of [0, 1]) for (const p of edge) {
          expect(p[axis]).toBeGreaterThan(Math.min(from[axis], end[axis]) - 0.5);
          expect(p[axis]).toBeLessThan(Math.max(from[axis], end[axis]) + 0.5);
        }
      });
    }
  });
});
