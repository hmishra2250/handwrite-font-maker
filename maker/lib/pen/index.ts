import { areaD, EndType, FillRule, inflatePathsD, JoinType, simplifyPathsD, unionD } from "clipper2-ts";
import { getStrokeOutlinePoints, type StrokePoint } from "perfect-freehand";
import type { Ink, Ring, Vec } from "../types";
import { bounds, dist, resample } from "./geom";

const toD = (ink: Ink) => ink.map((r) => r.map(([x, y]) => ({ x, y })));
const fromD = (paths: { x: number; y: number }[][]): Ink => paths.map((p) => p.map(({ x, y }): Vec => [x, y]));

/**
 * Merges overlapping rings into clean ink: outer edges anticlockwise, holes clockwise, no crossings. Areas smaller than
 * `speck` square units go, both as dots and as pinholes.
 */
export function clean(rings: Ink, speck = 40): Ink {
  // Clipper calls a path with positive area an outer edge, and we feed it y up, so the directions already match.
  return fromD(unionD(toD(rings), FillRule.NonZero, 3).filter((p) => Math.abs(areaD(p)) > speck));
}

/** The same shape with far fewer points: none moves the edge by more than `by` units. Merging and growing cost per point. */
export const thin = (ink: Ink, by = 0.15): Ink => fromD(simplifyPathsD(toD(ink), by));

/** Adds points on long pieces so that neighbours are at most `step` apart, as `Ink` promises. */
export const even = (ink: Ink, step = 6): Ink =>
  ink.map((r) => r.flatMap((p, i) => {
    const q = r[(i + 1) % r.length], n = Math.ceil(dist(p, q) / step);
    return n < 2 ? [p] : Array.from({ length: n }, (_, k): Vec => [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n]);
  }));

/** Grows (by > 0) or shrinks the ink evenly on every side. */
export const swell = (ink: Ink, by: number): Ink => (by ? fromD(inflatePathsD(toD(ink), by, JoinType.Round, EndType.Polygon, 2, 3, 0.1)) : ink);

/** The outline a round pen leaves along one stroke. `press` is 0..1 per point, 0.5 being normal. */
export function strokeRing(stroke: Vec[], pen: number, press?: number[]): Ring {
  const points = press ? stroke : resample(stroke, 9), line: StrokePoint[] = [];
  let run = 0;
  points.forEach((p, i) => {
    const prev = line[line.length - 1], d = prev ? dist(prev.point as Vec, p) : 0;
    if (prev && d < 0.5) return;
    run += d;
    line.push({ point: p, pressure: press?.[i] ?? 0.5, vector: prev ? [(prev.point[0] - p[0]) / d, (prev.point[1] - p[1]) / d] : [1, 0], distance: d, runningLength: run });
  });
  if (run < pen * 0.12) {
    // A tap leaves a slightly heavy, slightly uneven blob, as a real nib does.
    const [x, y] = points[0], r = pen * 0.62, lean = ((((x * 7 + y * 13) % 31) + 31) % 31) / 5;
    return Array.from({ length: 24 }, (_, i): Vec => {
      const a = (i / 24) * 2 * Math.PI, k = r * (1 + 0.09 * Math.cos(2 * a + lean));
      return [x + k * Math.cos(a), y + k * Math.sin(a)];
    });
  }
  line[0].vector = line[1].vector;
  const raw = getStrokeOutlinePoints(line, { size: pen, thinning: 0.55, smoothing: 0.32, simulatePressure: false, last: true }) as Vec[];
  // The outline points steer a smooth curve that passes halfway between them.
  const out: Ring = [], n = raw.length;
  for (let i = 0; i < n; i++) {
    const a = raw[(i + n - 1) % n], b = raw[i], c = raw[(i + 1) % n];
    const p: Vec = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q: Vec = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2];
    const steps = Math.min(10, Math.max(1, Math.ceil((dist(p, b) + dist(b, q)) / 6)));
    for (let k = 0; k < steps; k++) {
      const t = k / steps, u = 1 - t;
      out.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]);
    }
  }
  return out;
}

/** The ink left by some strokes in font units, moved so that it starts at x = 0. `dx` is how far it moved. */
export function strokesToInk(strokes: Vec[][], pen: number, press?: number[][]): { ink: Ink; dx: number } {
  const rings = strokes.filter((s) => s.length).map((s, i) => strokeRing(s, pen, press?.[i])).map((r) => (r.reduce((a, p, i) => a + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0) < 0 ? r.slice().reverse() : r));
  // Ink bleeds shut across a hair-thin gap; this does the same, so no edge ever touches itself after rounding.
  const ink = even(thin(swell(thin(swell(clean(thin(rings)), 2.5)), -2.5))), dx = -bounds(ink).x;
  return { ink: ink.map((r) => r.map(([x, y]): Vec => [x + dx, y])), dx };
}
