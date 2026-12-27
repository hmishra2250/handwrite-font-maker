import { clamp, dist, resample } from "@/lib/pen/geom";
import { cloud, type Cloud } from "@/lib/suggest/stretch";
import type { Vec } from "@/lib/types";

/** A letter as evenly spaced points: x and y in turn, the pen's direction at each point, and which stroke it belongs to. */
export type Path = { at: Cloud; heading: Cloud; stroke: Uint8Array };

const length = (s: Vec[]) => s.reduce((sum, p, i) => (i ? sum + dist(s[i - 1], p) : 0), 0);

function aim(at: Cloud, stroke: Uint8Array, heading: Cloud): void {
  for (let i = 0; i < stroke.length; i++) {
    const a = stroke[i - 1] === stroke[i] ? i - 1 : i, b = stroke[i + 1] === stroke[i] ? i + 1 : i;
    const dx = at[2 * b] - at[2 * a], dy = at[2 * b + 1] - at[2 * a + 1], d = Math.sqrt(dx * dx + dy * dy) || 1;
    heading[2 * i] = dx / d;
    heading[2 * i + 1] = dy / d;
  }
}

/** Points about `step` apart, at least two to a stroke, so a dot is a very short line. */
export function path(strokes: Vec[][], step: number): Path {
  const parts = strokes.map((s) => {
    const n = clamp(Math.round(length(s) / step) + 1, 2, 60), even = resample(s, length(s) / (n - 1) || 1);
    return even.length > 1 ? even : [s[0], s[0]];
  });
  const at = cloud(parts.flat()), stroke = Uint8Array.from(parts.flatMap((p, k) => p.map(() => k))), heading = new Float64Array(at.length);
  aim(at, stroke, heading);
  return { at, stroke, heading };
}
/** A writing to lay templates over: about 90 points, whatever its size. */
export const sample = (strokes: Vec[][]): Path => path(strokes, Math.max(2, strokes.reduce((s, t) => s + length(t), 0) / 90));

export const strokesOf = (at: Cloud, stroke: Uint8Array): Vec[][] => {
  const out: Vec[][] = [];
  stroke.forEach((k, i) => (out[k] ??= []).push([at[2 * i], at[2 * i + 1]]));
  return out;
};

const box = (p: Cloud) => {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.length; i += 2) {
    x0 = Math.min(x0, p[i]);
    x1 = Math.max(x1, p[i]);
    y0 = Math.min(y0, p[i + 1]);
    y1 = Math.max(y1, p[i + 1]);
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: Math.max(40, x1 - x0), h: Math.max(40, y1 - y0) };
};

export type Fit = {
  at: Cloud;
  /** Mean gap between the pen lines, both ways, and the furthest any ink is from the fitted line. */
  gap: number;
  far: number;
  /** 0 to 1: how much of the template had to fold, flip or shrink, or hides on top of another part. A sign that the letter was written another way. */
  broken: number;
};

/** Share of points that lie on another part of the same letter: a loop squeezed flat, a bar laid over another stroke. */
function doubled(at: Cloud, stroke: Uint8Array): number {
  let count = 0;
  for (let i = 0; i < stroke.length; i++) {
    for (let j = 0; j < stroke.length; j++) {
      if ((stroke[i] !== stroke[j] || Math.abs(i - j) > 3) && (at[2 * i] - at[2 * j]) ** 2 + (at[2 * i + 1] - at[2 * j + 1]) ** 2 < 15 ** 2) {
        count++;
        break;
      }
    }
  }
  return count / stroke.length;
}

/**
 * Lays a template over a real writing of the same letter, bending it as little as needed, whatever order and direction
 * the strokes were written in. Points look for ink nearby that runs the same way, and ink looks for points. The
 * template starts out stiff and gets softer, so big parts find their place before small ones.
 */
export function register(t: Path, to: Path, stiffness = [40, 20, 10, 5, 2.5, 1.2, 0.6, 0.4, 0.3]): Fit {
  const T = t.stroke.length, N = to.stroke.length, a = t.at, b = to.at, from = box(a), goal = box(b), TURN = 70 ** 2, share = T / N;
  const kx = clamp(goal.w / from.w, 0.5, 2), ky = clamp(goal.h / from.h, 0.5, 2);
  const now = new Float64Array(2 * T), rest = new Float64Array(2 * T), heading = new Float64Array(2 * T), low = new Float64Array(T), near = new Int32Array(T);
  for (let k = 0; k < T; k++) {
    now[2 * k] = goal.x + (a[2 * k] - from.x) * kx;
    now[2 * k + 1] = goal.y + (a[2 * k + 1] - from.y) * ky;
  }
  // Springs between neighbours keep the spacing, springs over three points keep the curve. s0 is the diagonal of their
  // matrix, s1 and s2 the entries one and two places off it.
  const s0 = new Float64Array(T).fill(0.02), s1 = new Float64Array(T), s2 = new Float64Array(T), joined = (k: number) => k + 1 < T && t.stroke[k] === t.stroke[k + 1];
  for (let k = 0; k < T; k++) {
    if (joined(k)) {
      s0[k]++;
      s0[k + 1]++;
      s1[k]--;
    }
    if (joined(k) && joined(k + 1)) {
      s0[k] += 3;
      s0[k + 1] += 12;
      s0[k + 2] += 3;
      s1[k] -= 6;
      s1[k + 1] -= 6;
      s2[k] += 3;
    }
  }
  const weight = new Float64Array(T), pullX = new Float64Array(T), pullY = new Float64Array(T), d = new Float64Array(T), l1 = new Float64Array(T), l2 = new Float64Array(T), z = new Float64Array(2 * T);
  for (const stiff of stiffness) {
    aim(now, t.stroke, heading);
    low.fill(Infinity);
    weight.fill(0.5);
    pullX.fill(0);
    pullY.fill(0);
    for (let i = 0; i < N; i++) {
      const x = b[2 * i], y = b[2 * i + 1], hx = to.heading[2 * i], hy = to.heading[2 * i + 1];
      let best = 0, least = Infinity;
      for (let k = 0; k < T; k++) {
        const dx = now[2 * k] - x, dy = now[2 * k + 1] - y, cost = dx * dx + dy * dy + TURN * (1 - Math.abs(heading[2 * k] * hx + heading[2 * k + 1] * hy));
        if (cost < least) {
          least = cost;
          best = k;
        }
        if (cost < low[k]) {
          low[k] = cost;
          near[k] = i;
        }
      }
      weight[best] += share;
      pullX[best] += share * x;
      pullY[best] += share * y;
    }
    // The shape it wants to keep is the template under the one stretch that best explains the matches so far.
    let total = 0, mx = 0, my = 0, mu = 0, mv = 0;
    for (let k = 0; k < T; k++) {
      pullX[k] += 0.5 * b[2 * near[k]];
      pullY[k] += 0.5 * b[2 * near[k] + 1];
      total += weight[k];
      mx += weight[k] * a[2 * k];
      my += weight[k] * a[2 * k + 1];
      mu += pullX[k];
      mv += pullY[k];
    }
    mx /= total;
    my /= total;
    mu /= total;
    mv /= total;
    const hold = 180 * total;
    let xx = hold, xy = 0, yy = hold, xu = hold * kx, yu = 0, xv = 0, yv = hold * ky;
    for (let k = 0; k < T; k++) {
      const x = a[2 * k] - mx, y = a[2 * k + 1] - my, u = pullX[k] - weight[k] * mu, v = pullY[k] - weight[k] * mv;
      xx += weight[k] * x * x;
      xy += weight[k] * x * y;
      yy += weight[k] * y * y;
      xu += x * u;
      yu += y * u;
      xv += x * v;
      yv += y * v;
    }
    const det = xx * yy - xy * xy, wide = (xu * yy - yu * xy) / det, lean = (yu * xx - xu * xy) / det, rise = (xv * yy - yv * xy) / det, high = (yv * xx - xv * xy) / det;
    for (let k = 0; k < T; k++) {
      const x = a[2 * k] - mx, y = a[2 * k + 1] - my;
      rest[2 * k] = mu + wide * x + lean * y;
      rest[2 * k + 1] = mv + rise * x + high * y;
    }
    // Every point settles between its matches and its springs: a system that is solved from one end to the other and back.
    for (let k = 0; k < T; k++) {
      const p = k > 0 ? stiff * s1[k - 1] : 0, q = k > 1 ? stiff * s2[k - 2] : 0;
      l2[k] = k > 1 ? q / d[k - 2] : 0;
      l1[k] = k > 0 ? (p - (k > 1 ? l2[k] * d[k - 2] * l1[k - 1] : 0)) / d[k - 1] : 0;
      d[k] = stiff * s0[k] + weight[k] - (k > 0 ? l1[k] * l1[k] * d[k - 1] : 0) - (k > 1 ? l2[k] * l2[k] * d[k - 2] : 0);
      for (let c = 0; c < 2; c++) {
        const i = 2 * k + c, spring = s0[k] * rest[i] + (k + 1 < T ? s1[k] * rest[i + 2] : 0) + (k + 2 < T ? s2[k] * rest[i + 4] : 0) + (k > 0 ? s1[k - 1] * rest[i - 2] : 0) + (k > 1 ? s2[k - 2] * rest[i - 4] : 0);
        z[i] = (c ? pullY[k] : pullX[k]) + stiff * spring - (k > 0 ? l1[k] * z[i - 2] : 0) - (k > 1 ? l2[k] * z[i - 4] : 0);
      }
    }
    for (let k = T - 1; k >= 0; k--) for (let c = 0; c < 2; c++) {
      const i = 2 * k + c;
      now[i] = z[i] / d[k] - (k + 1 < T ? l1[k + 1] * now[i + 2] : 0) - (k + 2 < T ? l2[k + 2] * now[i + 4] : 0);
    }
  }
  return { at: now, ...judge(now, rest, t, b) };
}

function judge(now: Cloud, rest: Cloud, { at, stroke }: Path, b: Cloud): Omit<Fit, "at"> {
  const T = stroke.length, N = b.length / 2, near = new Float64Array(T).fill(Infinity);
  let back = 0, there = 0, far = 0;
  for (let i = 0; i < N; i++) {
    let least = Infinity;
    for (let k = 0; k < T; k++) {
      const q = (now[2 * k] - b[2 * i]) ** 2 + (now[2 * k + 1] - b[2 * i + 1]) ** 2;
      least = Math.min(least, q);
      near[k] = Math.min(near[k], q);
    }
    back += Math.sqrt(least) / N;
    far = Math.max(far, Math.sqrt(least));
  }
  for (const q of near) there += Math.sqrt(q) / T;
  let long = 0, lost = 0;
  for (let k = 0; k + 1 < T; k++) if (stroke[k] === stroke[k + 1]) {
    const i = 2 * k, ax = rest[i + 2] - rest[i], ay = rest[i + 3] - rest[i + 1], l = Math.hypot(ax, ay);
    long += l;
    if (Math.hypot(now[i + 2] - now[i] - ax, now[i + 3] - now[i + 1] - ay) > 0.85 * l) lost += l;
  }
  return { gap: (there + back) / 2, far, broken: Math.max(long ? lost / long : 0, doubled(now, stroke) - doubled(at, stroke) - 0.02) };
}
