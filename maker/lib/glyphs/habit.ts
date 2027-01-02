import { clamp } from "../pen/geom";
import type { Rhythm } from "../types";
import { gapFinder, sidesOf, standing } from "./gap";
import type { Writing } from "./measure";
import { memo } from "./memo";
import type { Lines } from "./neat";

/** Room this person leaves beyond what the shapes ask for: everywhere, after a letter and before one. */
export type Habit = { all: number; after: Map<string, number>; before: Map<string, number>; word?: number; /** Changes when any of this does. */ key: string };

const known = memo<Habit>(4);

/**
 * What the gaps measured on the page say about this person: how tight they write as a whole, and which letters they
 * give more or less room than their shape suggests. One measured gap is a poor witness, since a hand wanders by a tenth
 * of a letter, so little evidence moves things only a little and odd values hardly count.
 */
export function habitOf(writings: Writing[], lines: Lines, even: number, rhythm?: Rhythm): Habit {
  if (!rhythm) return { all: 0, after: new Map(), before: new Map(), key: "" };
  const key = `${even} ${rhythm.word} ${rhythm.pairs.join(" ")} ${writings.map((w) => w.key).join(" ")}`;
  return known(key, () => ({ ...learn(writings, lines, even, rhythm), key }));
}

/**
 * Gaps further than ODD from what we expect count for less and less. The other two say how many measured gaps it takes
 * to believe half of a habit. All three gave the smallest error with made-up people who copied two sentences.
 */
const ODD = 80, HALF_ALL = 2, HALF_SIDE = 3;
const trust = (off: number) => 1 / (1 + (off / ODD) ** 2);

function learn(writings: Writing[], lines: Lines, even: number, { pairs, word }: Rhythm): Omit<Habit, "key"> {
  const fit = gapFinder(lines, even), of = new Map<string, { left: Float64Array; right: Float64Array }[]>();
  for (const w of writings) {
    const { left, right } = sidesOf(w.ink, 0, w.box.x, w.box.w);
    of.set(w.letter.ch, [...(of.get(w.letter.ch) ?? []), { left: standing(left), right: standing(right) }]);
  }
  const expect = memo<number>(5000), seen = pairs.flatMap(([l, r, gap]) => {
    const a = of.get(l), b = of.get(r);
    // We do not know which of someone's writings of a letter stood there, so we expect the average.
    return a && b ? [{ l, r, off: gap - expect(l + r, () => a.reduce((s, x) => s + b.reduce((t, y) => t + fit(x.right, y.left), 0), 0) / (a.length * b.length)) }] : [];
  });
  const after = new Map<string, number>(), before = new Map<string, number>();
  let all = 0;
  for (let round = 0; round < 12; round++) {
    let sum = 0, total = HALF_ALL;
    for (const { l, r, off } of seen) { const e = off - (after.get(l) ?? 0) - (before.get(r) ?? 0), w = trust(e - all); sum += w * e; total += w; }
    all = clamp(sum / total, -70, 160);
    for (const [side, other, mine, theirs] of [[after, before, "l", "r"], [before, after, "r", "l"]] as const) {
      const sums = new Map<string, [number, number]>();
      for (const s of seen) {
        const e = s.off - all - (other.get(s[theirs]) ?? 0), w = trust(e - (side.get(s[mine]) ?? 0)), [a, b] = sums.get(s[mine]) ?? [0, HALF_SIDE];
        sums.set(s[mine], [a + w * e, b + w]);
      }
      sums.forEach(([a, b], ch) => side.set(ch, a / b));
    }
  }
  return { all, after, before, word };
}
