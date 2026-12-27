import type { Cubic, Outline, Vec } from "../types";
import { pointAt } from "./outline";

/** One side of a glyph's edge: the handles of its curve (none when straight) and the point it ends at. */
export type Side = { handles: Vec[]; end: Vec };

const between = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** An outline ready for a font with cubic curves: on whole units, with a point at every extreme. */
export const cubicSides = (outline: Outline): Side[][] => sides(outline, ([, a, b]) => [a, b], (from, handles, to) => uncrossed(from, onTheWay(from, handles, to, false), to));
/**
 * The same for TrueType, whose curves are quadratic: any number of handles, with a point implied halfway between two.
 * TrueType also wants its edges the other way round, outer ones clockwise.
 */
export const quadraticSides = (outline: Outline): Side[][] => sides(outline.map((curves) => curves.map(([a, b, c, d]): Cubic => [d, c, b, a]).reverse()), toQuadratic, (from, handles, to) => onTheWay(from, handles, to, true));

function sides(outline: Outline, handlesOf: (curve: Cubic) => Vec[], tidy: (from: Vec, handles: Vec[], to: Vec) => Vec[]): Side[][] {
  return outline.map((given) => {
    const curves = settle(given.flatMap(atExtremes)), n = curves.length, starts = curves.map((c) => c[0].map(Math.round) as Vec);
    const handles = curves.map((c) => (isStraight(c) ? [] : handlesOf(c)));
    // A handle next to two joints is placed at the first and then left alone.
    const placed = new Set<Vec>();
    curves.forEach((curve, i) => {
      const before = (i + n - 1) % n, h = handles[before], g = handles[i], a = h.at(-1) ?? starts[before], b = g[0] ?? starts[(i + 1) % n];
      const [c, d] = roundHandles(starts[i], a, b, !h.length || placed.has(a), !g.length || placed.has(b), curves[before], curve);
      if (h.length) h[h.length - 1] = c;
      if (g.length) g[0] = d;
      placed.add(c).add(d);
    });
    return curves.map((_, i): Side => ({ handles: tidy(starts[i], handles[i], starts[(i + 1) % n]), end: starts[(i + 1) % n] })).filter(({ end }, i) => end[0] !== starts[i][0] || end[1] !== starts[i][1]);
  }).filter((contour) => contour.length > 1);
}

/** Units a handle may be moved without anybody seeing it. */
const HAIR = 1;
/**
 * Cuts a curve wherever it turns back in x or y, so that there is a point at every extreme. A slant moves these places
 * away from the points. Where a handle only just points past its own end, `settle` makes it level instead.
 */
function atExtremes(curve: Cubic): Cubic[] {
  const cuts: { t: number; axis: 0 | 1 }[] = [];
  for (const axis of [0, 1] as const) {
    const p0 = curve[0][axis], p1 = curve[1][axis], p2 = curve[2][axis], p3 = curve[3][axis], low = Math.min(p0, p3), high = Math.max(p0, p3);
    if (Math.min(p1, p2) >= low - HAIR && Math.max(p1, p2) <= high + HAIR) continue;
    const a = p3 - 3 * p2 + 3 * p1 - p0, b = 2 * (p2 - 2 * p1 + p0), c = p1 - p0, root = Math.sqrt(b * b - 4 * a * c), up = Math.sign(p3 - p0);
    /** Whether a handle points past its own end by no more than a hair, and the other one does not go further that way. */
    const onlyJust = (own: number, other: number) => own > 0 && own <= HAIR && other <= HAIR;
    const turns = (Math.abs(a) < 1e-6 ? [-c / b] : [(-b - root) / (2 * a), (-b + root) / (2 * a)]).filter((t) => t > 0.001 && t < 0.999).sort((s, t) => s - t);
    if (onlyJust((p0 - p1) * up, (p0 - p2) * up)) turns.shift();
    if (onlyJust((p2 - p3) * up, (p1 - p3) * up)) turns.pop();
    turns.forEach((t) => cuts.push({ t, axis }));
  }
  const out: Cubic[] = [];
  let rest = curve, done = 0;
  for (const { t: cut, axis } of cuts.sort((p, q) => p.t - q.t)) {
    const t = (cut - done) / (1 - done), [a, b, c, d] = rest, ab = between(a, b, t), bc = between(b, c, t), cd = between(c, d, t), into = between(ab, bc, t), from = between(bc, cd, t), p = between(into, from, t);
    // Rounding would make a fold of a side shorter than a unit.
    if (Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(d[0] - p[0], d[1] - p[1])) < 1) continue;
    into[axis] = from[axis] = p[axis];
    out.push([a, ab, into, p]);
    rest = [p, from, cd, d];
    done = cut;
  }
  return [...out, rest];
}
/** Makes a handle level that points a hair past its own end, and the one across the joint too when that is as little. */
function settle(curves: Cubic[]): Cubic[] {
  const out = curves.map((c) => c.map((p) => [...p]) as Cubic);
  out.forEach((after, i) => {
    const before = out.at(i - 1)!, joint = after[0];
    for (const axis of [0, 1] as const) {
      const into = joint[axis] - before[2][axis], on = after[1][axis] - joint[axis], early = into * (joint[axis] - before[0][axis]) < 0, late = on * (after[3][axis] - joint[axis]) < 0;
      if (early || (late && Math.abs(into) <= HAIR)) before[2][axis] = joint[axis];
      if (late || (early && Math.abs(on) <= HAIR)) after[1][axis] = joint[axis];
    }
  });
  return out;
}
/**
 * Rounds handles. One that rounding has put just outside the ends, in x or in y, moves back in, or the curve would turn
 * there. The handles of quadratic curves must also keep their order, for the same reason.
 */
function onTheWay(from: Vec, handles: Vec[], to: Vec, inOrder: boolean): Vec[] {
  let start = from;
  return handles.map((h) => {
    const placed = h.map((v, axis) => {
      const near = Math.round(v), inside = Math.max(Math.min(start[axis], to[axis]), Math.min(Math.max(start[axis], to[axis]), near));
      return Math.abs(near - inside) <= 2 * HAIR ? inside : near;
    }) as Vec;
    if (inOrder) start = placed;
    return placed;
  });
}
/**
 * The two handles of a cubic curve may pass each other. Where rounding has let them do so by a unit too much, the curve
 * stops or turns for a moment, so the longer handle goes back a little.
 */
function uncrossed(from: Vec, handles: Vec[], to: Vec): Vec[] {
  if (handles.length) for (const axis of [0, 1] as const) for (let tries = 0; tries < 3; tries++) {
    const [h, g] = handles, way = Math.sign(to[axis] - from[axis]), a = (h[axis] - from[axis]) * way, b = (g[axis] - h[axis]) * way, c = (to[axis] - g[axis]) * way;
    if (b >= 0 || a <= 0 || c <= 0 || b * b < a * c) break;
    if (a > c) h[axis] -= way; else g[axis] += way;
  }
  return handles;
}

/** Whether both handles lie on the line between the ends. */
function isStraight([a, b, c, d]: Cubic): boolean {
  const dx = d[0] - a[0], dy = d[1] - a[1], length = Math.hypot(dx, dy);
  return [b, c].every((h) => {
    const x = h[0] - a[0], y = h[1] - a[1], along = x * dx + y * dy;
    return Math.abs(x * dy - y * dx) <= 0.4 * length && along >= -0.5 * length && along <= (length + 0.5) * length;
  });
}

const NEAR = [-1, 0, 1].flatMap((x) => [-1, 0, 1].map((y): Vec => [x, y])), HERE: Vec[] = [[0, 0]];
/**
 * Rounds the handles either side of a joint to whole units. Rounding each by itself can bend a smooth edge by a few
 * degrees, so this weighs the units next to each and keeps the pair that runs straightest through the joint.
 */
function roundHandles(p: Vec, a: Vec, b: Vec, keepA: boolean, keepB: boolean, before: Cubic, after: Cubic): [Vec, Vec] {
  const plain: [Vec, Vec] = [a.map(Math.round) as Vec, b.map(Math.round) as Vec];
  const ax = before[3][0] - before[2][0], ay = before[3][1] - before[2][1], bx = after[1][0] - after[0][0], by = after[1][1] - after[0][1];
  const smooth = Math.abs(ax * by - ay * bx) < 0.1 * Math.hypot(ax, ay) * Math.hypot(bx, by) && ax * bx + ay * by > 0, level = (Math.abs(ax) < 1e-3 && Math.abs(bx) < 1e-3) || (Math.abs(ay) < 1e-3 && Math.abs(by) < 1e-3);
  if (!smooth || level) return plain;
  /** Units to choose from: the point, its direction from the joint, and what it costs to move the handle there. */
  const near = (h: Vec, [x, y]: Vec, keep: boolean) => (keep ? HERE : NEAR).map(([i, j]) => {
    const to: Vec = [x + i, y + j], dx = to[0] - p[0], dy = to[1] - p[1], length = Math.hypot(dx, dy) || Infinity;
    return { to, dx: dx / length, dy: dy / length, cost: (to[0] - h[0]) ** 2 + (to[1] - h[1]) ** 2 + (length === Infinity ? 1e6 : 0) };
  });
  const those = near(b, plain[1], keepB);
  let best = plain, least = Infinity;
  for (const c of near(a, plain[0], keepA)) for (const d of those) {
    const cost = c.cost + d.cost + 3000 * (c.dx * d.dy - c.dy * d.dx) ** 2;
    if (cost < least) [best, least] = [[c.to, d.to], cost];
  }
  return best;
}

/** The handles of a run of quadratic curves that miss a cubic one by no more than `miss`. The method of fontTools' cu2qu. */
export function toQuadratic(curve: Cubic, miss = 0.6): Vec[] {
  for (let n = 1; ; n++) {
    const parts: Cubic[] = [], handles: Vec[] = [];
    for (let i = 0; i < n; i++) {
      const [a, b, c, d] = (parts[i] = part(curve, i / n, (i + 1) / n)), t = i / (n - 1);
      handles.push(n === 1 ? meeting(curve) : [(1 - t) * (1.5 * b[0] - 0.5 * a[0]) + t * (1.5 * c[0] - 0.5 * d[0]), (1 - t) * (1.5 * b[1] - 0.5 * a[1]) + t * (1.5 * c[1] - 0.5 * d[1])]);
    }
    if (n === 10 || parts.every((p, i) => isClose(p, i ? between(handles[i - 1], handles[i], 0.5) : p[0], handles[i], i < n - 1 ? between(handles[i], handles[i + 1], 0.5) : p[3], miss))) return handles;
  }
}
/** Whether a quadratic curve stays close to a cubic one: their difference is a cubic curve too, looked at in five places. */
function isClose(cubic: Cubic, from: Vec, handle: Vec, to: Vec, miss: number): boolean {
  const gap = (i: number, k: 0 | 1) => (i === 0 ? from[k] : i === 3 ? to[k] : ((i === 1 ? from[k] : to[k]) + 2 * handle[k]) / 3) - cubic[i][k];
  const x = [gap(0, 0), gap(1, 0), gap(2, 0), gap(3, 0)], y = [gap(0, 1), gap(1, 1), gap(2, 1), gap(3, 1)];
  return [0.5, 0.25, 0.75, 0, 1].every((t) => {
    const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t;
    return (a * x[0] + b * x[1] + c * x[2] + d * x[3]) ** 2 + (a * y[0] + b * y[1] + c * y[2] + d * y[3]) ** 2 <= miss * miss;
  });
}
/** The stretch of a curve between two times. */
function part(c: Cubic, from: number, to: number): Cubic {
  const slope = (t: number, i: 0 | 1) => (to - from) * ((1 - t) ** 2 * (c[1][i] - c[0][i]) + 2 * (1 - t) * t * (c[2][i] - c[1][i]) + t * t * (c[3][i] - c[2][i]));
  const a = pointAt(c, from), d = pointAt(c, to);
  return [a, [a[0] + slope(from, 0), a[1] + slope(from, 1)], [d[0] - slope(to, 0), d[1] - slope(to, 1)], d];
}
/** Where the directions at both ends meet; nowhere when they are parallel. */
function meeting([a, b, c, d]: Cubic): Vec {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = d[0] - c[0], vy = d[1] - c[1], s = ((d[0] - a[0]) * vy - (d[1] - a[1]) * vx) / (ux * vy - uy * vx);
  return Number.isFinite(s) ? [a[0] + ux * s, a[1] + uy * s] : [Infinity, Infinity];
}
