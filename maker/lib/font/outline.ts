import { clamp, median } from "../pen/geom";
import type { Cubic, Ink, Outline, Ring, Vec } from "../types";

/** Even points along a stretch of edge. */
type Path = { x: Float64Array; y: Float64Array };
/** A place where one curve ends and the next begins. `at` counts points along the path; the directions have length 1. */
type Joint = { at: number; p: Vec; into: Vec; out: Vec };

const STEP = 4;
/** Turns sharper than this are corners; gentler ones are bends. */
const CORNER = (30 * Math.PI) / 180;

/**
 * Smooth curves around the ink, with a point at every real corner and at every extreme, as type tools expect.
 * Coordinates are not rounded, so a letter can still be moved or scaled without loss.
 *
 * The edge is first smoothed between its corners, which removes the grain of a photo, and only then are curves fitted.
 * Fitting straight to a grainy edge copies the grain and takes about three times as many points.
 */
export function inkToOutline(ink: Ink): Outline {
  const fit = (closeness: number) => ink.map((ring) => fitRing(ring, closeness)).filter((curves) => curves.length > 1);
  const outline = fit(1);
  // Where two edges run very close together the curves may touch. Following the ink more closely keeps them apart.
  return crosses(outline) ? fit(0.3) : outline;
}

/** SVG path data. The picture is y down, so the letter stands above y = 0. */
export function outlineToSvg(outline: Outline): string {
  const at = ([x, y]: Vec) => `${+x.toFixed(1)} ${+(-y).toFixed(1)}`;
  return outline.map((curves) => `M${at(curves[0][0])}${curves.map(([, a, b, end]) => `C${at(a)} ${at(b)} ${at(end)}`).join("")}Z`).join("");
}

export const pointAt = ([a, b, c, d]: Cubic, t: number): Vec => {
  const u = 1 - t, i = u * u * u, j = 3 * u * u * t, k = 3 * u * t * t, l = t * t * t;
  return [i * a[0] + j * b[0] + k * c[0] + l * d[0], i * a[1] + j * b[1] + k * c[1] + l * d[1]];
};

function fitRing(ring: Ring, closeness: number): Cubic[] {
  const { total, walk, tip } = walker(ring);
  if (!(total > 8)) return [];
  const n = Math.max(16, Math.round(total / STEP)), step = total / n, lead = 20;

  // How far does a gentle smoothing move the edge? A little everywhere is grain, a lot in one place is a corner.
  // The ring goes round but the smoothing does not, so it gets a run-up on both sides.
  const raw = walk(-lead * step, total + lead * step, n + 2 * lead + 1), longest = total / 3;
  const off = distances(raw, smooth(raw, Math.min(60, longest) / step)).subarray(lead, lead + n);
  const grain = Math.min(0.3, median([...off])), grainy = clamp((grain - 0.12) / 0.12, 0, 1);
  const wave = Math.min(longest, (40 + 20 * grainy) * (0.5 + 0.5 * closeness)), miss = (0.75 + 0.5 * grainy) * closeness;
  const least = Math.max(1.3, 6 * grain) * (0.5 + 0.5 * closeness);

  // Cut at the corners, smooth each piece by itself, and look again for corners hidden by their neighbours.
  let cuts: number[] = [], pieces: Path[] = [];
  let found = peaks(off, least).map((i) => tip(i * step, STEP * 1.6));
  for (let round = 0; round < 3 && (found.length || !round); round++) {
    for (const s of found) if (cuts.every((c) => Math.abs(c - s) > STEP * 1.5 && Math.abs(c - s) < total - STEP * 1.5)) cuts.push(s);
    cuts = cuts.sort((a, b) => a - b);
    found = [];
    pieces = cuts.map((from, k) => {
      const length = (cuts[k + 1] ?? cuts[0] + total) - from, count = Math.max(2, Math.round(length / STEP)) + 1, gap = length / (count - 1);
      // A photo rounds corners off. Points near a cut count little there, so that the sides carry on straight to it.
      const blunt = length > 30 ? 6 * grainy : 0, piece = walk(from, from + length, count);
      const calm = smooth(piece, Math.min(wave, longest) / gap, (i) => (Math.min(i, count - 1 - i) * gap < blunt ? 0.02 : 1));
      found.push(...peaks(distances(piece, calm).fill(0, 0, 2).fill(0, count - 2), (least * wave) / 60).map((i) => tip(from + i * gap, STEP * 1.6)));
      return calm;
    });
  }

  let joints: Joint[];
  if (cuts.length) joints = pieces.map((next, k) => join(pieces.at(k - 1)!, next, 8 * grainy));
  else {
    // No corners at all, as in a dot: begin at the rightmost point.
    const calm = smooth(raw, wave / step), x = calm.x.subarray(lead, lead + n), y = calm.y.subarray(lead, lead + n);
    const first = x.indexOf(Math.max(...x)), turn = (v: Float64Array) => Float64Array.from({ length: n + 1 }, (_, i) => v[(first + i) % n]);
    pieces = [{ x: turn(x), y: turn(y) }];
    const up: Vec = [0, Math.sign(pieces[0].y[1] - pieces[0].y[n - 1]) || 1];
    joints = [{ at: 0, p: [x[first], y[first]], into: up, out: up }];
  }

  const curves: Cubic[] = [];
  pieces.forEach((path, k) => {
    const last = path.x.length - 1, end = joints[(k + 1) % joints.length];
    [path.x[0], path.y[0]] = joints[k].p;
    [path.x[last], path.y[last]] = end.p;
    let from = joints[k];
    for (const joint of [...extremes(path, miss), { ...end, at: last }]) {
      if (joint.at < last && Math.min(joint.at - from.at, last - joint.at) * STEP < 5) continue;
      fitStretch(path, from, joint, miss, curves);
      from = joint;
    }
  });
  return curves.filter(([a, , , d]) => a[0] !== d[0] || a[1] !== d[1]);
}

/** Lets you walk round a ring by distance. */
function walker(ring: Ring) {
  const points: Ring = [], at: number[] = [];
  let total = 0;
  for (const p of ring) {
    const last = points.at(-1), d = last ? Math.hypot(p[0] - last[0], p[1] - last[1]) : 0;
    if (last && d < 0.05) continue;
    points.push(p);
    at.push((total += d));
  }
  if (points.length) {
    total += Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]);
    points.push(points[0]);
    at.push(total);
  }
  const round = (s: number) => ((s % total) + total) % total;
  /** `count` even points from one distance to another. Distances below zero or past the end go on round the ring. */
  const walk = (from: number, to: number, count: number): Path => {
    const x = new Float64Array(count), y = new Float64Array(count);
    let i = 1, before = 0;
    for (let k = 0; k < count; k++) {
      const s = round(from + ((to - from) * k) / (count - 1));
      if (s < before) i = 1;
      before = s;
      while (at[i] < s) i++;
      const [ax, ay] = points[i - 1], [bx, by] = points[i], f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1);
      x[k] = ax + (bx - ax) * f;
      y[k] = ay + (by - ay) * f;
    }
    return { x, y };
  };
  /** The ring's own point within `reach` of a distance that sticks out most from the straight line past it. */
  const tip = (s: number, reach: number): number => {
    const { x, y } = walk(s - 3 * reach, s + 3 * reach, 2);
    let best = round(s), most = -1;
    for (let i = 1; i < points.length; i++) {
      const away = Math.abs(at[i] - round(s));
      if (Math.min(away, total - away) > reach) continue;
      const out = Math.abs((points[i][0] - x[0]) * (y[1] - y[0]) - (points[i][1] - y[0]) * (x[1] - x[0]));
      if (out > most) [most, best] = [out, round(at[i])];
    }
    return best;
  };
  return { total, walk, tip };
}

/**
 * Removes wiggles shorter than about `wave` points and keeps longer shapes: the smoothest path that still stays close
 * to the points (Whittaker 1923, third differences). `weight` says how much each point counts.
 */
function smooth(path: Path, wave: number, weight: (i: number) => number = () => 1): Path {
  const n = path.x.length;
  if (n < 5) return { x: path.x.slice(), y: path.y.slice() };
  const strength = (2 * Math.sin(Math.PI / Math.max(2, wave))) ** -6;
  // The equations only link points up to three apart: d is their diagonal, e, f and g the lines beside it.
  const d = Float64Array.from({ length: n }, (_, i) => weight(i)), e = new Float64Array(n), f = new Float64Array(n), g = new Float64Array(n), x = path.x.map((v, i) => v * d[i]), y = path.y.map((v, i) => v * d[i]);
  for (let i = 0; i + 3 < n; i++) {
    d[i] += strength; d[i + 1] += 9 * strength; d[i + 2] += 9 * strength; d[i + 3] += strength;
    e[i] -= 3 * strength; e[i + 1] -= 9 * strength; e[i + 2] -= 3 * strength;
    f[i] += 3 * strength; f[i + 1] += 3 * strength;
    g[i] -= strength;
  }
  for (let i = 0; i < n; i++) {
    const a = i > 0 ? e[i - 1] : 0, b = i > 1 ? f[i - 2] : 0, c = i > 2 ? g[i - 3] : 0;
    const da = i > 0 ? d[i - 1] * a : 0, db = i > 1 ? d[i - 2] * b : 0;
    d[i] -= da * a + db * b + (i > 2 ? d[i - 3] * c * c : 0);
    e[i] = (e[i] - (i > 0 ? da * f[i - 1] : 0) - (i > 1 ? db * g[i - 2] : 0)) / d[i];
    f[i] = (f[i] - (i > 0 ? da * g[i - 1] : 0)) / d[i];
    g[i] /= d[i];
    for (const v of [x, y]) v[i] -= (i > 0 ? a * v[i - 1] : 0) + (i > 1 ? b * v[i - 2] : 0) + (i > 2 ? c * v[i - 3] : 0);
  }
  for (const v of [x, y]) for (let i = n - 1; i >= 0; i--) v[i] = v[i] / d[i] - (i + 1 < n ? e[i] * v[i + 1] : 0) - (i + 2 < n ? f[i] * v[i + 2] : 0) - (i + 3 < n ? g[i] * v[i + 3] : 0);
  return { x, y };
}

const distances = (a: Path, b: Path) => a.x.map((x, i) => Math.hypot(x - b.x[i], a.y[i] - b.y[i]));
/** Where the values rise above `least`, counting only the highest within three either side. */
const peaks = (v: Float64Array, least: number): number[] =>
  [...v.keys()].filter((i) => v[i] > least && [-3, -2, -1, 1, 2, 3].every((k) => !(v[i + k] > v[i] || (v[i + k] === v[i] && k < 0))));

/** The joint between two pieces of edge: a corner, or a tight bend if they run on in nearly the same direction. */
function join(a: Path, b: Path, reach: number): Joint {
  const heading = ({ x, y }: Path, i: number, by: number): Vec => {
    const dx = by * (4 * x[i + by] - 3 * x[i] - x[i + 2 * by]), dy = by * (4 * y[i + by] - 3 * y[i] - y[i + 2 * by]), length = Math.hypot(dx, dy) || 1;
    return [dx / length, dy / length];
  };
  const m = a.x.length - 1, into = heading(a, m, -1), out = heading(b, 0, 1), dx = b.x[0] - a.x[m], dy = b.y[0] - a.y[m];
  const p: Vec = [a.x[m] + dx / 2, a.y[m] + dy / 2], turn = into[0] * out[1] - into[1] * out[0], ahead = into[0] * out[0] + into[1] * out[1];
  if (Math.abs(Math.atan2(turn, ahead)) > CORNER) {
    // Both sides are carried on until they meet, unless that is far off.
    const s = (dx * out[1] - dy * out[0]) / turn, t = (dx * into[1] - dy * into[0]) / turn;
    return { at: 0, p: Math.abs(s) < reach && Math.abs(t) < reach ? [a.x[m] + into[0] * s, a.y[m] + into[1] * s] : p, into, out };
  }
  const length = Math.hypot(into[0] + out[0], into[1] + out[1]), way: Vec = [(into[0] + out[0]) / length, (into[1] + out[1]) / length];
  return { at: 0, p, into: way, out: way };
}

/** The places where a path turns back in x or y by more than `least`, in order. */
function extremes({ x, y }: Path, least: number): Joint[] {
  const out: Joint[] = [];
  for (const [v, w, flat] of [[x, y, false], [y, x, true]] as const) {
    let top = 0, bottom = 0, rising: boolean | null = null;
    const add = (i: number) => {
      if (!i) return;
      // The true turning point lies between points: take it from the parabola through three of them.
      const bend = v[i - 1] - 2 * v[i] + v[i + 1], f = bend ? clamp((v[i - 1] - v[i + 1]) / (2 * bend), -0.5, 0.5) : 0;
      const along = (u: Float64Array) => u[i] + ((u[i + 1] - u[i - 1]) / 2) * f + ((u[i - 1] - 2 * u[i] + u[i + 1]) / 2) * f * f;
      const way = Math.sign(w[i + 1] - w[i - 1]) || 1, d: Vec = flat ? [way, 0] : [0, way];
      out.push({ at: i + f, p: flat ? [along(w), along(v)] : [along(v), along(w)], into: d, out: d });
    };
    for (let i = 1; i < v.length; i++) {
      if (v[i] > v[top]) top = i;
      if (v[i] < v[bottom]) bottom = i;
      if (rising !== false && v[top] - v[i] > least) { add(top); rising = false; top = bottom = i; }
      else if (rising !== true && v[i] - v[bottom] > least) { add(bottom); rising = true; top = bottom = i; }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Covers a stretch with as few curves as it takes to miss by no more than `miss`. */
function fitStretch(path: Path, from: Joint, to: Joint, miss: number, curves: Cubic[]): void {
  const whole = fitCurve(path, from, to), first = Math.ceil(from.at + 1.2), last = Math.floor(to.at - 1.2);
  if (whole.miss <= miss || last <= first) {
    curves.push(whole.curve);
    return;
  }
  const cutAt = (i: number): Joint => {
    const dx = path.x[i + 1] - path.x[i - 1], dy = path.y[i + 1] - path.y[i - 1], length = Math.hypot(dx, dy) || 1, d: Vec = [dx / length, dy / length];
    return { at: i, p: [path.x[i], path.y[i]], into: d, out: d };
  };
  // Try two, moving the cut towards the half that fits worse.
  for (let lo = first, hi = last; lo <= hi; ) {
    const i = (lo + hi) >> 1, cut = cutAt(i), a = fitCurve(path, from, cut), b = fitCurve(path, cut, to);
    if (a.miss <= miss && b.miss <= miss) {
      curves.push(a.curve, b.curve);
      return;
    }
    if (a.miss < b.miss) lo = i + 1;
    else hi = i - 1;
  }
  // Two are not enough: take the longest curve that fits and go on from its end.
  let cut = cutAt(first), best = fitCurve(path, from, cut);
  for (let lo = first + 1, hi = last; lo <= hi; ) {
    const i = (lo + hi) >> 1, next = cutAt(i), fit = fitCurve(path, from, next);
    if (fit.miss <= miss) [cut, best, lo] = [next, fit, i + 1];
    else hi = i - 1;
  }
  curves.push(best.curve);
  fitStretch(path, cut, to, miss, curves);
}

const SAMPLES = 14, ROUNDS = 4, when = new Float64Array(SAMPLES);
/**
 * The curve with given ends and end directions that comes closest to the path, and how far it misses. Only the lengths
 * of the two handles are free. Each round measures straight across the curve, so points may slide along it.
 */
function fitCurve({ x, y }: Path, from: Joint, to: Joint): { curve: Cubic; miss: number } {
  const [ax, ay] = from.p, [bx, by] = to.p, [ux, uy] = from.out, vx = -to.into[0], vy = -to.into[1];
  const first = Math.ceil(from.at + 0.3), points = Math.floor(to.at - 0.3) - first + 1, m = Math.min(points, SAMPLES);
  const curve = (a: number, b: number): Cubic => [from.p, [ax + ux * a, ay + uy * a], [bx + vx * b, by + vy * b], to.p];
  let length = 0, px = ax, py = ay;
  for (let i = first; i < first + points; i++) {
    length += Math.hypot(x[i] - px, y[i] - py);
    [px, py] = [x[i], y[i]];
  }
  length += Math.hypot(bx - px, by - py);
  if (m < 1) return { curve: curve(length / 3, length / 3), miss: 0 };

  // Handles never reach past the point where the two end directions meet. That keeps the bend even and free of loops.
  const turn = ux * vy - uy * vx, sa = ((bx - ax) * vy - (by - ay) * vx) / turn, sb = ((bx - ax) * uy - (by - ay) * ux) / turn, meet = Math.abs(turn) > 1e-3 && sa > 0 && sb > 0;
  const mostA = meet ? Math.min(sa, 0.9 * length) : 0.9 * length, mostB = meet ? Math.min(sb, 0.9 * length) : 0.9 * length;
  const usualA = Math.min(length / 3, mostA * 0.7), usualB = Math.min(length / 3, mostB * 0.7), pull = (m * 0.1) / (length * length);
  const pick = (i: number) => first + (m > 1 ? Math.round((i * (points - 1)) / (m - 1)) : 0);
  for (let i = 0; i < m; i++) when[i] = (pick(i) - from.at) / (to.at - from.at);

  let a = usualA, b = usualB, miss = 0;
  for (let round = 0; ; round++) {
    const p1x = ax + ux * a, p1y = ay + uy * a, p2x = bx + vx * b, p2y = by + vy * b;
    let aa = pull, ab = 0, bb = pull, ra = pull * (usualA - a), rb = pull * (usualB - b);
    miss = 0;
    for (let i = 0; i < m; i++) {
      const qx = x[pick(i)], qy = y[pick(i)];
      for (let slid = false; ; slid = true) {
        const t = when[i], u = 1 - t, b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
        const ex = qx - (b0 * ax + b1 * p1x + b2 * p2x + b3 * bx), ey = qy - (b0 * ay + b1 * p1y + b2 * p2y + b3 * by);
        const dx = 3 * (u * u * (p1x - ax) + 2 * u * t * (p2x - p1x) + t * t * (bx - p2x)), dy = 3 * (u * u * (p1y - ay) + 2 * u * t * (p2y - p1y) + t * t * (by - p2y)), speed = Math.sqrt(dx * dx + dy * dy) || 1e-9;
        if (!slid) {
          when[i] = clamp(t + (ex * dx + ey * dy) / (speed * speed), 0.001, 0.999);
          continue;
        }
        const nx = -dy / speed, ny = dx / speed, r = ex * nx + ey * ny, ja = (ux * nx + uy * ny) * b1, jb = (vx * nx + vy * ny) * b2;
        miss = Math.max(miss, Math.abs(r));
        aa += ja * ja; ab += ja * jb; bb += jb * jb; ra += ja * r; rb += jb * r;
        break;
      }
    }
    if (round === ROUNDS - 1) return { curve: curve(a, b), miss };
    const det = aa * bb - ab * ab;
    a = Math.min(mostA, Math.max(0.08 * length, a + (ra * bb - rb * ab) / det));
    b = Math.min(mostB, Math.max(0.08 * length, b + (rb * aa - ra * ab) / det));
  }
}

/** Whether any two edges of an outline cross, seen as short straight lines. */
export function crosses(outline: Outline): boolean {
  type Line = { x0: number; x1: number; y0: number; y1: number; a: Vec; b: Vec };
  const lines = outline.flatMap((curves) => {
    const points = curves.flatMap((c) => {
      const n = clamp(Math.ceil(Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]) / 12), 2, 8);
      return Array.from({ length: n }, (_, i) => pointAt(c, i / n));
    });
    return points.map((a, i): Line => {
      const b = points[(i + 1) % points.length];
      return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]), a, b };
    });
  }).sort((p, q) => p.x0 - q.x0);
  const side = (a: Vec, b: Vec, c: Vec) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return lines.some((p, i) => {
    for (let j = i + 1; j < lines.length && lines[j].x0 <= p.x1; j++) {
      const q = lines[j];
      if (q.y0 > p.y1 || q.y1 < p.y0 || p.a === q.b || p.b === q.a) continue;
      if (side(p.a, p.b, q.a) * side(p.a, p.b, q.b) < 0 && side(q.a, q.b, p.a) * side(q.a, q.b, p.b) < 0) return true;
    }
    return false;
  });
}
