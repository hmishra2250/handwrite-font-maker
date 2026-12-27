import type { Vec } from "../types";

/** Points of a letter for number crunching: x and y in turn. */
export type Cloud = Float64Array;
export const cloud = (points: Vec[]): Cloud => Float64Array.from(points.flat());

/** x' = wide·x + lean·y and y' = rise·x + high·y. */
export type Stretch = { wide: number; lean: number; rise: number; high: number };
export const stretched = (c: Cloud, s: Stretch, dx = 0, dy = 0): Cloud => c.map((v, i) => (i % 2 ? s.rise * c[i - 1] + s.high * v + dy : s.wide * v + s.lean * c[i + 1] + dx));

export type Box = { x0: number; x1: number; y0: number; y1: number };
export function boxOf(c: Cloud): Box {
  const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let i = 0; i < c.length; i += 2) {
    b.x0 = Math.min(b.x0, c[i]);
    b.x1 = Math.max(b.x1, c[i]);
    b.y0 = Math.min(b.y0, c[i + 1]);
    b.y1 = Math.max(b.y1, c[i + 1]);
  }
  return b;
}

/** For every point of `a`, the index of the nearest point of `b`, written into `out`. Returns the mean distance. */
export function match(a: Cloud, b: Cloud, out: Int32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 2) {
    let best = 0, low = Infinity;
    for (let j = 0; j < b.length; j += 2) {
      const dx = a[i] - b[j], dy = a[i + 1] - b[j + 1], d = dx * dx + dy * dy;
      if (d < low) {
        low = d;
        best = j;
      }
    }
    out[i >> 1] = best;
    sum += Math.sqrt(low);
  }
  return sum / (a.length / 2);
}

export type Fit = { s: Stretch; dx: number; dy: number; /** The mean gap that is left. */ miss: number };

/**
 * The stretch and lean that lays letter `a` best over letter `b`, wherever either stands. Every point of both looks for
 * its nearest partner in the other letter, the best stretch for these pairs is worked out, and again. `pull` holds it
 * back towards no change, so a dash or a dot cannot ask for a wild one.
 */
export function stretchOnto(a: Cloud, b: Cloud, rounds = 8, pull = 0.25): Fit {
  const n = a.length >> 1, m = b.length >> 1, there = new Int32Array(n), back = new Int32Array(m), from = boxOf(a), to = boxOf(b);
  let fit: Fit = { s: { wide: 1, lean: 0, rise: 0, high: 1 }, dx: (to.x0 + to.x1 - from.x0 - from.x1) / 2, dy: (to.y0 + to.y1 - from.y0 - from.y1) / 2, miss: 0 };
  for (let round = 0; ; round++) {
    const moved = stretched(a, fit.s, fit.dx, fit.dy), miss = (match(moved, b, there) + match(b, moved, back)) / 2;
    if (round === rounds) return { ...fit, miss };
    let mx = 0, my = 0, mu = 0, mv = 0;
    const count = n + m, each = (visit: (x: number, y: number, u: number, v: number) => void) => {
      for (let i = 0; i < n; i++) visit(a[2 * i], a[2 * i + 1], b[there[i]], b[there[i] + 1]);
      for (let j = 0; j < m; j++) visit(a[back[j]], a[back[j] + 1], b[2 * j], b[2 * j + 1]);
    };
    each((x, y, u, v) => {
      mx += x / count;
      my += y / count;
      mu += u / count;
      mv += v / count;
    });
    const hold = count * 3600 * pull;
    let xx = hold, xy = 0, yy = hold, xu = hold, yu = 0, xv = 0, yv = hold;
    each((x0, y0, u0, v0) => {
      const x = x0 - mx, y = y0 - my, u = u0 - mu, v = v0 - mv;
      xx += x * x;
      xy += x * y;
      yy += y * y;
      xu += x * u;
      yu += y * u;
      xv += x * v;
      yv += y * v;
    });
    const det = xx * yy - xy * xy, s = { wide: (xu * yy - yu * xy) / det, lean: (yu * xx - xu * xy) / det, rise: (xv * yy - yv * xy) / det, high: (yv * xx - xv * xy) / det };
    fit = { s, dx: mu - s.wide * mx - s.lean * my, dy: mv - s.rise * mx - s.high * my, miss };
  }
}
