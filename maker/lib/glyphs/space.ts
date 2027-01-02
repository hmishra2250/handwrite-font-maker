import { median } from "../pen/geom";
import type { FontSpec } from "../types";
import { closest, gapFinder, standing, widen, type Sides } from "./gap";
import type { Habit } from "./habit";
import type { Lines } from "./neat";

export type Piece = {
  name: string;
  ch: string;
  sides: Sides;
  /** How many writings of this character take turns. 0 for a character that the person did not write. */
  turns: number;
  /** For a letter with an accent: the number of the piece without it. `sides` are then measured from that piece's box. */
  like?: number;
};
/** Room before and after each piece, and what some pairs need on top of that. `word` is the white between two words. */
export type Spacing = { before: number[]; after: number[]; kerning: FontSpec["kerning"]; word: number };

/** Lower case letters by how often English uses them, in percent. Other languages differ, but not by much for spacing. */
const OFTEN = new Map([..."etaoinshrdlcumwfgypbvkjxqz"].map((c, i) => [c, [12.7, 9.1, 8.2, 7.5, 7, 6.7, 6.3, 6.1, 6, 4.3, 4, 2.8, 2.8, 2.4, 2.4, 2.2, 2, 2, 1.9, 1.5, 1, 0.8, 0.15, 0.15, 0.1, 0.07][i]]));
/** Four kinds of characters: small letters, capitals, digits and marks that stand next to letters. Then all other signs. */
const kindOf = (ch: string) => (/\p{Ll}/u.test(ch) ? 0 : /\p{Lu}/u.test(ch) ? 1 : /\p{Nd}/u.test(ch) ? 2 : ".,:;!?'\"-‘’“”„‚()«»¿¡/–…".includes(ch) ? 3 : 4);
/** How often each kind (rows) is followed by each kind (columns). */
const FOLLOWS = [[1, 0.02, 0.01, 0.35, 0.01], [0.7, 0.35, 0.04, 0.1, 0.01], [0.02, 0.03, 0.4, 0.1, 0.02], [0.15, 0.1, 0.05, 0.15, 0.01], [0.01, 0.01, 0.05, 0.01, 0.01]];
/** Rare signs and letters we made up are tried next to these only, which is enough to space them well. */
const TYPICAL = "noetairsdlvkgHOTA10.,?!)";
/** Accented letters that whole languages lean on; the rest are rarer. */
const COMMON = new Set("éàèêçáíóúñãõäöüßåøæışğąęłóśżčšžřěůőűăâîșțëïôû");
/** The most pairs worth storing for the looks, the most in all when letters would touch without them, and the smallest change anyone would see. The old kerning table holds 10,920. */
const MOST_PAIRS = 5000, MOST_IN_ALL = 10000, LEAST_KERN = 8;
/** What stands next to digits in prices, dates and temperatures. */
const BY_DIGITS = "%‰°€£¥$₹#/½¼¾+-=×";
/** How far tails below the line may push two letters apart, as a share of the height of small letters. */
const TAILS = 0.2;
/** A pair is kept in any case when it would come this much nearer than allowed: at 1 the ink touches. */
const NEAR = 0.7;
/** How bad a pair looks without its kerning: a big change is missed far more than a small one, and letters that touch are the worst. */
const harm = (by: number, touch: boolean) => by * by + (touch ? 40_000 : 0);
/** The `most` best of some pairs. */
const bestOf = (all: number[], worth: Float64Array, most: number) => (all.length > most ? all.sort((a, b) => worth[b] - worth[a]).slice(0, most) : all);

/** Pairs of pieces with a distance and a weight each. Plain number arrays, because every slider move goes through 50,000 of them. */
const pairList = (most: number) => {
  const i = new Int16Array(most), j = new Int16Array(most), gap = new Float64Array(most), worth = new Float64Array(most), must = new Uint8Array(most);
  return { i, j, gap, worth, /** Without it their ink would touch. */ must, n: 0, add(a: number, b: number, by: number, how: number, touch = false) { i[this.n] = a; j[this.n] = b; gap[this.n] = by; must[this.n] = touch ? 1 : 0; worth[this.n++] = how; } };
};

/**
 * Finds room around every letter from its shape and the person's habits. `even` is the white between two straight
 * stems when they have shown us no habit. No two letters may come nearer than a little less than half a stroke, except for long tails.
 */
export function space(pieces: Piece[], lines: Lines, pen: number, even: number, habit: Habit): Spacing {
  const size = pieces.length, core = pieces.flatMap((p, i) => (p.like === undefined ? [i] : [])), kinds = pieces.map((p) => kindOf(p.ch)), typical = pieces.map((p) => TYPICAL.includes(p.ch));
  const often = pieces.map((p, i) => {
    const [plain, accent] = p.ch.normalize("NFD").toLowerCase();
    return Math.sqrt(((OFTEN.get(plain) ?? 1) * (kinds[i] === 1 ? 0.25 : 1) * (accent ? (COMMON.has(p.ch.toLowerCase()) ? 0.1 : 0.02) : 1)) / (p.turns || 3));
  });
  const extra = pieces.map((p) => habit.all / 2 + (habit.after.get(p.ch) ?? 0)), lead = pieces.map((p) => habit.all / 2 + (habit.before.get(p.ch) ?? 0));
  const apart = 20 + pen * 0.2, bubble = pieces.map((p) => widen(p.sides.right, apart)), wide = pieces.map((p) => (p.like === undefined ? { left: standing(p.sides.left), right: standing(p.sides.right) } : null)), fit = gapFinder(lines, even);

  /** The least gap between two pieces. A tail that sweeps far to the left would tear a word apart, as in eg gs: it pushes only so far beyond what looks even, and then crosses. */
  const nearest = (i: number, j: number, looks: number) => {
    const body = closest(bubble[i], pieces[j].sides.left, apart, "standing");
    return Math.max(body, Math.min(closest(bubble[i], pieces[j].sides.left, apart, "tails"), Math.max(body, looks) + lines.x * TAILS));
  };
  // The pairs worth looking at, the gap each should have, and how often it occurs.
  const pairs = pairList(core.length ** 2), least = new Float64Array(core.length ** 2), common = pieces.map((p, i) => p.turns > 0 && kinds[i] < 4);
  const digit = kinds.map((k) => k === 2), sign = pieces.map((p) => BY_DIGITS.includes(p.ch)), rest: number[] = [];
  for (const i of core) for (const j of core) {
    if (!typical[i] && !typical[j] && !(common[i] && common[j]) && !(digit[i] && (digit[j] || sign[j])) && !(digit[j] && sign[i])) {
      if ((kinds[i] < 4 || (sign[i] && common[j])) && (kinds[j] < 4 || (sign[j] && common[i]))) rest.push(i * size + j);
      continue;
    }
    const looks = fit(wide[i]!.right, wide[j]!.left) + extra[i] + lead[j];
    least[pairs.n] = nearest(i, j, looks);
    pairs.add(i, j, Math.max(least[pairs.n], looks), often[i] * often[j] * FOLLOWS[kinds[i]][kinds[j]]);
  }

  // Fonts store a fixed amount for each side of a glyph. Find the amounts that suit the most common pairs best; what is
  // left over becomes pair kerning. Characters we made up have no say in the room around the person's own letters.
  const made = pieces.map((p) => p.turns === 0), after = new Float64Array(size), before = new Float64Array(size), sum = new Float64Array(size), total = new Float64Array(size);
  const settle = (mine: Float64Array, me: Int16Array, other: Float64Array, you: Int16Array) => {
    sum.fill(0);
    total.fill(0);
    for (let k = 0; k < pairs.n; k++) {
      const m = me[k], off = pairs.gap[k] - other[you[k]], odd = (off - mine[m]) / 25, w = made[you[k]] && !made[m] ? 0 : pairs.worth[k] / (1 + odd * odd);
      sum[m] += w * off;
      total[m] += w;
    }
    for (const c of core) mine[c] = total[c] ? sum[c] / total[c] : even / 2;
  };
  for (let round = 0; round < 6; round++) {
    settle(after, pairs.i, before, pairs.j);
    settle(before, pairs.j, after, pairs.i);
  }
  const own = core.filter((c) => !made[c]), shift = (median(own.map((c) => after[c])) - median(own.map((c) => before[c]))) / 2;
  for (const c of core) { after[c] = Math.round(after[c] - shift); before[c] = Math.round(before[c] + shift); }

  const neighbours = core.filter((c) => common[c] && kinds[c] !== 2), accented = pieces.flatMap((p, i) => (p.like === undefined ? [] : [i]));
  const kern = pairList(pairs.n + rest.length + 2 * neighbours.length * accented.length), usual = new Int16Array(size * size);
  for (let k = 0; k < pairs.n; k++) {
    const i = pairs.i[k], j = pairs.j[k], room = after[i] + before[j], by = Math.round(pairs.gap[k] - room);
    if (Math.abs(by) < LEAST_KERN) continue;
    usual[i * size + j] = by;
    kern.add(i, j, by, harm(by, least[k] - room > apart) * pairs.worth[k], least[k] - room > NEAR * apart);
  }
  // Letters that seldom meet are not spaced with care, but they must not run into each other either.
  for (const both of rest) {
    const i = Math.floor(both / size), j = both % size, short = Math.round(nearest(i, j, after[i] + before[j]) - after[i] - before[j]);
    if (short >= LEAST_KERN) (usual[both] = short), kern.add(i, j, short, harm(short, short > apart) * often[i] * often[j] * FOLLOWS[kinds[i]][kinds[j]] * 0.1, short > NEAR * apart);
  }
  // An accented letter is spaced like the plain one, unless its accent would run into a neighbour.
  for (const a of accented) {
    const base = pieces[a].like!;
    after[a] = after[base];
    before[a] = before[base];
    const pair = (i: number, j: number, by: number, share: number) => {
      const short = nearest(i, j, after[i] + before[j] + by) - after[i] - before[j], all = Math.round(short > by + 5 ? short : by);
      if (Math.abs(all) >= LEAST_KERN) kern.add(i, j, all, harm(all, short > apart) * share * often[a], short > NEAR * apart);
    };
    for (const c of neighbours) {
      pair(c, a, usual[c * size + base], often[c] * FOLLOWS[kinds[c]][kinds[a]]);
      pair(a, c, usual[base * size + c], often[c] * FOLLOWS[kinds[a]][kinds[c]]);
    }
  }
  // What keeps letters apart goes first; what only looks better gets the room that is left.
  const all = Array.from({ length: kern.n }, (_, k) => k), needed = bestOf(all.filter((k) => kern.must[k]), kern.worth, MOST_IN_ALL), best = [...needed, ...bestOf(all.filter((k) => !kern.must[k]), kern.worth, Math.min(MOST_PAIRS, MOST_IN_ALL - needed.length))];
  return {
    // Below the first of these widths, words run together, however narrow the person's own spaces are.
    before: [...before], after: [...after], word: Math.max(0.38 * lines.x + even, habit.word ?? 0.62 * lines.x + even),
    kerning: best.sort((a, b) => kern.worth[b] - kern.worth[a]).map((k) => ({ left: pieces[kern.i[k]].name, right: pieces[kern.j[k]].name, by: kern.gap[k] })),
  };
}
