import type { Pieces } from "@/lib/photo/pieces";
import { apply, fourPoints, inverse, type Mat } from "@/lib/photo/raster";
import type { Vec } from "@/lib/types";
import type { Truth } from "./load";

/** The way the pen really went for every letter, in pixels of the straightened page. */
export function paths(truth: Truth, toPhoto: Mat): Vec[][][] {
  const [w, h] = truth.page, there = fourPoints([[0, 0], [w, 0], [w, h], [0, h]], truth.corners), back = inverse(toPhoto);
  return truth.letters.map(({ box: [x, y, bw, bh], strokes }) => {
    const seen = strokes.map((s) => s.map(([a, b]) => apply(there, a, b))), xs = seen.flat().map((q) => q[0]), ys = seen.flat().map((q) => q[1]);
    // The paper is bent, which moves a letter but hardly changes it: its box says where it ended up.
    const dx = x + bw / 2 - (Math.min(...xs) + Math.max(...xs)) / 2, dy = y + bh / 2 - (Math.min(...ys) + Math.max(...ys)) / 2;
    return seen.map((s) => s.map(([a, b]) => apply(back, a + dx, b + dy)));
  });
}

/** Which ink belongs to which letter. */
export type Owner = {
  /** For each letter: how many pixels of a piece lie on its strokes. */
  on: Map<number, number>[];
  /** For each stroke of each letter: the piece under every step of the pen, 0 where the ink was lost. */
  under: Int32Array[][];
  /** Pixels in each piece, and the pieces it touches. */
  size: Float64Array;
  touch: Set<number>[];
};
export function ownerOf(p: Pieces, ways: Vec[][][], pen: number): Owner {
  const size = new Float64Array(p.list.length + 1), { w, h, map } = p, r = pen / 2 + 1.6, near = Math.max(1.5, 0.5 * pen);
  const touch = Array.from({ length: p.list.length + 1 }, () => new Set<number>());
  for (let i = 0; i < map.length; i++) if (map[i]) {
    size[map[i]]++;
    for (const j of [i + 1, i + w, i + w + 1, i + w - 1]) if (map[j] && map[j] !== map[i]) touch[map[i]].add(map[j]), touch[map[j]].add(map[i]);
  }
  const spots: [number, number, number][] = [];
  for (let y = -Math.ceil(near); y <= near; y++) for (let x = -Math.ceil(near); x <= near; x++) if (x * x + y * y <= near * near) spots.push([x, y, x * x + y * y]);
  spots.sort((a, b) => a[2] - b[2]);
  const on: Map<number, number>[] = [], under: Int32Array[][] = [];
  for (const way of ways) {
    const steps = way.map((s) => {
      const out: Vec[] = [s[0]];
      for (let i = 1; i < s.length; i++) {
        const [ax, ay] = s[i - 1], [bx, by] = s[i], n = Math.ceil(Math.hypot(bx - ax, by - ay));
        for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
      }
      return out;
    }), all = steps.flat(), x0 = Math.floor(Math.min(...all.map((q) => q[0])) - r), y0 = Math.floor(Math.min(...all.map((q) => q[1])) - r), W = Math.ceil(Math.max(...all.map((q) => q[0])) + r) - x0 + 1, H = Math.ceil(Math.max(...all.map((q) => q[1])) + r) - y0 + 1, hit = new Uint8Array(W * H), mine = new Map<number, number>();
    for (const [x, y] of all) for (let Y = Math.floor(y - r); Y <= y + r; Y++) for (let X = Math.floor(x - r); X <= x + r; X++) if (X >= x0 && Y >= y0 && X < x0 + W && Y < y0 + H && (X + 0.5 - x) ** 2 + (Y + 0.5 - y) ** 2 <= r * r) hit[(Y - y0) * W + X - x0] = 1;
    for (let Y = Math.max(0, y0); Y < Math.min(h, y0 + H); Y++) for (let X = Math.max(0, x0); X < Math.min(w, x0 + W); X++) {
      const id = map[Y * w + X];
      if (id && hit[(Y - y0) * W + X - x0]) mine.set(id, (mine.get(id) ?? 0) + 1);
    }
    on.push(mine);
    under.push(steps.map((s) => Int32Array.from(s, ([x, y]) => {
      for (const [dx, dy] of spots) {
        const X = Math.floor(x + dx), Y = Math.floor(y + dy);
        if (X >= 0 && Y >= 0 && X < w && Y < h && map[Y * w + X]) return map[Y * w + X];
      }
      return 0;
    })));
  }
  return { on, under, size, touch };
}

export type Held = {
  /** How much of the letter's strokes these pieces hold, and the least of any one stroke. */
  all: number;
  least: number;
  /** Ink of something else for each part of the letter's own: attached to it, and in marks beside it. */
  extra: number;
  stray: number;
};
export function holds(o: Owner, p: Pieces, letter: number, ids: readonly number[]): Held {
  let inside = 0, extra = 0, stray = 0, got = 0, steps = 0, least = 1;
  const seen = new Set<number>();
  for (const i of ids) {
    if (seen.has(i)) continue;
    // One mark: the pieces that hang together.
    let own = 0, all = 0;
    seen.add(i);
    for (const stack = [i]; stack.length; ) {
      const k = stack.pop()!;
      own += o.on[letter].get(k) ?? 0, all += o.size[k];
      for (const j of o.touch[k]) if (ids.includes(j) && !seen.has(j)) seen.add(j), stack.push(j);
    }
    inside += own;
    if (own < all / 2) stray += all - own;
    else extra += all - own;
  }
  for (const s of o.under[letter]) {
    let n = 0;
    for (const id of s) if (ids.includes(id)) n++;
    got += n, steps += s.length, least = Math.min(least, n / s.length);
  }
  return { all: got / steps, least, extra: inside ? extra / inside : 9, stray: inside ? stray / inside : 9 };
}
/**
 * Whole and clean enough that a person would take it for the letter as it was written. The limits come from looking at
 * some 1,800 borderline letters: a little ink of a neighbour that hangs on does no harm, a speck beside the letter does.
 */
export const isRight = ({ all, least, extra, stray }: Held) => all >= 0.86 && least >= 0.55 && extra <= 0.2 && stray <= 0.04;
