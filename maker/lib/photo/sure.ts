import { area } from "../pen/geom";
import type { Ink } from "../types";
import { boxOf, fitOf, type Alignment, type Match, type Text } from "./align";
import type { Pieces } from "./pieces";
import { TREES } from "./sure-trees";

/** Characters that are never complete in one piece, and in how many they come. */
const PARTS: Record<string, number> = { "%": 3, ...Object.fromEntries([...'ij!?:;="áéíóúüñÁÉÍÓÚÜÑ'].map((c) => [c, 2])) };
/** Without its dot a letter is asked about, however sure the reader is. A dot can be too faint to see in the photo, or stick to its stroke. */
const DOTS = "ij!?:;";
export const solids = (ink: Ink) => ink.filter((r) => area(r) > 0).length, bare = (ch: string, ink: Ink) => DOTS.includes(ch) && solids(ink) < 2;

const logit = (v: number, least = 0.001) => Math.log(Math.max(least, Math.min(1 - least, v)) / (1 - Math.max(least, Math.min(1 - least, v))));
/** What the app knows about a letter that says whether it is the right one, cut out whole and clean. tools/photo/sure.py learned from these numbers, in this order. */
export function cluesOf(p: Pieces, a: Alignment, text: Text, pen: number, size: number): (m: Match, ink: Ink) => number[] {
  const here = new Map<number, Match[]>(), fit = fitOf(p, a), loose = a.left.map((q) => p.list[q - 1]), side = (m: Match) => [m.at - 1, m.at + 1].filter((q) => text.chars[q]?.line === text.chars[m.at].line);
  for (const m of a.matches) here.set(m.at, [...(here.get(m.at) ?? []), m]);
  // Who wrote a line twice has each letter twice: the neighbour is the one in the same row.
  const beside = (m: Match, q: number) => here.get(q)?.find((o) => o.line === m.line) ?? here.get(q)?.[0];
  return (m, ink) => {
    const b = boxOf(p, m.pieces), near = side(m).flatMap((q) => beside(m, q) ?? []).map((o) => logit(o.chance * o.whole));
    return [
      m.belief, m.chance, m.whole, m.place, m.clear ?? 0,
      // How well its neighbours in the text read, and how many of them were not found: this may be one of them.
      near.reduce((s, v) => s + v, 0) / Math.max(1, near.length), side(m).filter((q) => !here.has(q)).length,
      // Ink around it that no letter wanted, in squares of the pen's width.
      loose.reduce((n, o) => (Math.max(b.x0 - o.x1, o.x0 - b.x1, b.y0 - o.y1, o.y0 - b.y1) < 0.25 * size ? n + o.size / pen ** 2 : n), 0), m.odd ? 1 : 0,
      // Parts too many or too few, and how much of the ink on the whole page makes sense.
      solids(ink) - (PARTS[m.ch] ?? 1), fit,
    ];
  };
}

/** For a browser that cannot run the cutting network: what the reader says, each counted as much as it was worth on test photos. */
const uncut = ({ whole, place, belief }: Match) => 0.89 + 0.58 * logit(belief) + 0.8 * logit(whole) + 0.17 * logit(place);
/** How likely a letter is the right one, from 0 to 1. Of the letters called 95 to 98 % sure, about that many were right on test photos by people the trees had not seen. */
export function sureOf(m: Match, clues: number[]): number {
  if (m.clear === undefined) return 1 / (1 + Math.exp(-uncut(m)));
  let sum = TREES.start;
  for (const [ask, limit, low, high, value] of TREES.trees) {
    let i = 0;
    while (ask[i] >= 0) i = clues[ask[i]] <= limit[i] ? low[i] : high[i];
    sum += value[i];
  }
  return 1 / (1 + Math.exp(-sum));
}
