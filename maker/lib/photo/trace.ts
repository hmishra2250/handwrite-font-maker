import { areaD, differenceD, FillRule } from "clipper2-ts";
import { clean, even, swell, thin } from "../pen";
import { bounds, dist, median, resample } from "../pen/geom";
import { usualScale } from "../scale";
import type { Flag, Ink, Letter, Rhythm, Ring, Vec } from "../types";
import { boxOf, type Alignment, type Match, type Text } from "./align";
import type { Frame } from "./frame";
import type { Pieces } from "./pieces";
import { apply } from "./raster";
import { bare, cluesOf, sureOf } from "./sure";

export type Traced = { letters: Letter[]; rhythm: Rhythm | undefined; /** Font units per pixel of the frame. */ scale: number };

/** Below this the app asks. That was 3 to 4 of about 80 characters a photo. */
export const ASK = 0.97;

/** Nothing this large, in font units, is a letter. In a picture that is no page of writing a hedge may be taken for one, and browsers refuse a font with it. */
const HUGE = 3000;

/** Turns the letters found on a page into smooth shapes in font units, and measures how the person spaces them. `photo` is the size of the photo, to tell which letters its edge cuts off. */
export function trace(frame: Omit<Frame, "pen0">, p: Pieces, a: Alignment, text: Text, page: string, photo?: { w: number; h: number }): Traced {
  const good = a.matches.filter((m) => m.chance > 0.25), at = (m: Match) => boxOf(p, m.pieces), rise = (m: Match, b = at(m)) => a.lines[m.line].base((b.x0 + b.x1) / 2) - b.y0;
  const sized = good.filter((m) => a.lines[m.line].xHeight < Infinity), small = sized.filter((m) => "acemnorsuvwxz".includes(m.ch)).map((m) => rise(m)), tall = sized.filter((m) => /[A-Zbdfhkl0-9]/.test(m.ch)).map((m) => rise(m));
  const xh = small.length > 2 ? median(small) : tall.length > 2 ? median(tall) / 1.5 : frame.size * 0.78, cap = tall.length > 2 ? median(tall) : xh * 1.55;
  // Someone whose capitals are huge or tiny next to their small letters still gets a usable size.
  const scale = usualScale(xh, Math.min(2.3 * xh, Math.max(1.1 * xh, cap)));

  // A piece where two strokes cross can belong to two letters, so every letter marks its own.
  const mine = new Uint8Array(p.list.length + 1);
  /** Ink that runs up to the edge of the photo: there is more of this letter than can be seen. The sheet is known in blocks of 6 pixels, so the ink ends up to 4 before the edge. */
  const beyond = (b: ReturnType<typeof at>) => {
    if (b.x0 < 2 || b.y0 < 2 || b.x1 > p.w - 3 || b.y1 > p.h - 3) return true;
    if (!photo) return false;
    const out = (x: number, y: number) => {
      const [u, v] = apply(frame.toPhoto, x + 0.5, y + 0.5), [u1, v1] = apply(frame.toPhoto, x + 1.5, y + 0.5), near = 5 * Math.hypot(u1 - u, v1 - v) + 1;
      return u < near || v < near || u > photo.w - near || v > photo.h - near;
    };
    if (![[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].some(([x, y]) => out(x, y))) return false;
    for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (mine[p.map[y * p.w + x]] && out(x, y)) return true;
    return false;
  };
  const clues = cluesOf(p, a, text, frame.pen, frame.size);
  const letters: Letter[] = [], boxes = new Map<Match, { x0: number; x1: number }>();
  a.matches.forEach((m, i) => {
    const b = at(m), line = a.lines[m.line], base = line.xHeight < Infinity ? line.base : () => b.y1, own = (v: number) => m.pieces.forEach((q) => (mine[q] = v));
    own(1);
    const shape = outline(frame, p, mine, 1, b), cutOff = beyond(b);
    own(0);
    if (!shape) return;
    const set = settle(shape, base, scale, frame.pen);
    if (!set || set.ink.some((r) => r.some(([x, y]) => x > HUGE || Math.abs(y) > HUGE))) return;
    const { ink, x0, x1 } = set;
    boxes.set(m, { x0, x1 });
    const flags: Flag[] = [], sure = sureOf(m, clues(m, ink));
    // Nobody can say how sure a letter is that the reader never learned.
    if (sure < ASK || m.odd || text.chars[m.at].cls < 0 || bare(m.ch, ink)) flags.push("unsure");
    if (shape.cuts.length) flags.push("touching");
    if (shape.dark < 0.55 * frame.full) flags.push("faint");
    if (cutOff) flags.push("cut-off");
    letters.push({ id: `${page}-${i}`, ch: m.ch, source: "photo", ink, sure, ...(flags.length ? { flags } : {}), from: { page, box: { x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 } } });
  });

  // Gaps between neighbours in words, and between words. Rows of single letters are spread out on purpose and say nothing.
  const pairs: Rhythm["pairs"] = [], words: number[] = [], single = (at: number) => {
    const c = text.chars, alone = (k: number) => c[k]?.space && (k + 1 >= c.length || c[k + 1].space);
    return alone(at) && (alone(at + 1) || alone(at - 1));
  };
  a.matches.forEach((m, i) => {
    const n = a.matches[i + 1], l = boxes.get(m), r = n && boxes.get(n);
    if (!l || !r || n.line !== m.line || n.at !== m.at + 1 || m.chance < 0.3 || n.chance < 0.3 || (single(m.at) && single(n.at))) return;
    const gap = r.x0 - l.x1;
    if (text.chars[n.at].space) words.push(gap);
    else if (gap > -300 && gap < 500) pairs.push([m.ch, n.ch, Math.round(gap)]);
  });
  return { letters, scale, rhythm: pairs.length > 5 ? { pairs, word: Math.round(words.length ? median(words) : 260) } : undefined };
}

/** Brings a letter from the picture into font units: standing on its line, its left end at 0, cut ends made round. */
export function settle(shape: { rings: Ring[]; cuts: Vec[] }, base: (x: number) => number, scale: number, pen: number): { ink: Ink; x0: number; x1: number } | null {
  const up = (q: Vec): Vec => [q[0] * scale, (base(q[0]) - q[1]) * scale];
  let ink = thin(clean(shape.rings.map((r) => r.map(up))), 0.35);
  if (!ink.length) return null;
  if (shape.cuts.length) ink = roundCuts(ink, shape.cuts.map(up), pen * scale);
  const box = bounds(ink);
  return { ink: even(ink.map((r) => r.map(([x, y]): Vec => [x - box.x, y]))), x0: box.x, x1: box.x + box.w };
}

/** The edge of one letter in pixels, found between them, with the places where it was cut from a neighbour. `owner` says which letter a piece belongs to. */
export function outline(f: Pick<Frame, "ink" | "edge">, p: { map: ArrayLike<number>; w: number; h: number }, owner: ArrayLike<number>, me: number, b: { x0: number; y0: number; x1: number; y1: number }): { rings: Ring[]; cuts: Vec[]; dark: number } | null {
  const w = b.x1 - b.x0 + 5, h = b.y1 - b.y0 + 5, v = new Float32Array(w * h), cuts: Vec[] = [];
  let dark = 0, count = 0;
  const mine = (x: number, y: number) => x >= 0 && y >= 0 && x < p.w && y < p.h && p.map[y * p.w + x] > 0 && owner[p.map[y * p.w + x]] === me;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const x = b.x0 - 2 + c, y = b.y0 - 2 + r, k = y * p.w + x;
    if (x < 0 || y < 0 || x >= p.w || y >= p.h) {
      v[r * w + c] = -0.05;
      continue;
    }
    const d = f.ink.d[k] - f.edge.d[k];
    if (mine(x, y)) {
      v[r * w + c] = Math.max(d, 0.004);
      dark += f.ink.d[k];
      count++;
      for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (X >= 0 && Y >= 0 && X < p.w && Y < p.h && p.map[Y * p.w + X] && !mine(X, Y)) cuts.push([(x + X) / 2 + 0.5, (y + Y) / 2 + 0.5]);
    } else v[r * w + c] = p.map[k] ? -Math.max(0.05, Math.abs(d)) : Math.min(d, -0.004);
  }
  if (!count) return null;
  const rings = march(v, w, h).map((r) => soften(r.map(([x, y]): Vec => [x + b.x0 - 1.5, y + b.y0 - 1.5]))).filter((r) => r.length > 5);
  return { rings, cuts, dark: dark / count };
}

/** Closed lines where the values cross zero, positive areas always on the same side. */
export function march(v: Float32Array, w: number, h: number): Ring[] {
  const next = new Map<number, number>(), point = new Map<number, Vec>();
  const edge = (x: number, y: number, down: boolean): number => {
    const id = 2 * (y * w + x) + (down ? 1 : 0);
    if (!point.has(id)) {
      const a = v[y * w + x], c = down ? v[(y + 1) * w + x] : v[y * w + x + 1], t = a / (a - c);
      point.set(id, down ? [x, y + t] : [x + t, y]);
    }
    return id;
  };
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
    const i = y * w + x, a = v[i] > 0, b = v[i + 1] > 0, c = v[i + w + 1] > 0, d = v[i + w] > 0, k = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0);
    if (!k || k === 15) continue;
    const T = () => edge(x, y, false), R = () => edge(x + 1, y, true), B = () => edge(x, y + 1, false), L = () => edge(x, y, true), go = (p: number, q: number) => next.set(p, q);
    switch (k) {
      case 1: go(L(), T()); break;
      case 2: go(T(), R()); break;
      case 3: go(L(), R()); break;
      case 4: go(R(), B()); break;
      case 6: go(T(), B()); break;
      case 7: go(L(), B()); break;
      case 8: go(B(), L()); break;
      case 9: go(B(), T()); break;
      case 11: go(B(), R()); break;
      case 12: go(R(), L()); break;
      case 13: go(R(), T()); break;
      case 14: go(T(), L()); break;
      default: {
        // Two corners across from each other: joined when the middle is ink too.
        const joined = v[i] + v[i + 1] + v[i + w] + v[i + w + 1] > 0;
        if (k === 5) joined ? (go(L(), B()), go(R(), T())) : (go(L(), T()), go(R(), B()));
        else joined ? (go(T(), L()), go(B(), R())) : (go(T(), R()), go(B(), L()));
      }
    }
  }
  const rings: Ring[] = [];
  while (next.size) {
    const [start] = next.keys(), ring: Ring = [];
    for (let at: number | undefined = start; at !== undefined && next.has(at); ) {
      ring.push(point.get(at)!);
      const to: number = next.get(at)!;
      next.delete(at);
      at = to;
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}

/** Takes the pixel jitter out of a closed line without shrinking it: smooth, then push back, a few times. */
function soften(ring: Ring): Ring {
  let r = resample([...ring, ring[0]], 0.7).slice(0, -1);
  if (r.length < 8) return ring;
  for (let round = 0; round < 4; round++) for (const by of [0.5, -0.525]) {
    const n = r.length;
    r = r.map((q, i): Vec => {
      const a = r[(i + n - 1) % n], c = r[(i + 1) % n];
      return [q[0] + by * ((a[0] + c[0]) / 2 - q[0]), q[1] + by * ((a[1] + c[1]) / 2 - q[1])];
    });
  }
  return r;
}

/** A pen leaves round ends; where a joined letter was cut, the straight edge is rounded the same way. */
export function roundCuts(ink: Ink, cuts: Vec[], pen: number): Ink {
  const toD = (i: Ink) => i.map((r) => r.map(([x, y]) => ({ x, y }))), open = swell(swell(ink, -0.3 * pen), 0.3 * pen);
  if (!open.length) return ink;
  const corners = differenceD(toD(ink), toD(open), FillRule.NonZero, 2).filter((c) => {
    if (Math.abs(areaD(c)) < 4) return false;
    const m: Vec = [c.reduce((s, q) => s + q.x, 0) / c.length, c.reduce((s, q) => s + q.y, 0) / c.length];
    return cuts.some((q) => dist(q, m) < 0.75 * pen);
  });
  if (!corners.length) return ink;
  // Grown a hair, so that no sliver stays behind.
  const cut = swell(corners.map((c) => c.map((q): Vec => [q.x, q.y])), 0.6), left = differenceD(toD(ink), toD(cut), FillRule.NonZero, 2).map((c) => c.map((q): Vec => [q.x, q.y]));
  return clean(left, Math.max(40, 0.12 * pen * pen));
}
