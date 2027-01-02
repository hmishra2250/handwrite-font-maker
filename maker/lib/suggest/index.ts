import { strokesToInk } from "../pen";
import { bounds, clamp, dist, lerp, median, penWidth } from "../pen/geom";
import { SMALL, TALL } from "../scale";
import type { Letter, Vec } from "../types";
import { bend } from "./bend";
import { guess } from "./guess";
import { habitOf, HABITS } from "./habits";
import { spine } from "./spine";
import { boxOf, cloud, stretched, stretchOnto, type Cloud, type Stretch } from "./stretch";
import { PARTS, ZONES, type Styles, type Way } from "./styles";

export { loadStyles, type Styles } from "./styles";

/** A letter the person wrote: its centre line, the usual way of writing it that comes closest, and how theirs is stretched. */
type Known = { ch: string; at: Cloud; way: Way; s: Stretch; miss: number };
/** All of them, which of their letters show the habit of their group, and where they stood before they were brought to the size of the usual letters. */
type Hand = { known: Known[]; habits: { ch: string; has: boolean }[]; pen: number; size: number; floor: number };

/** One number for a person out of one for each letter. Small and tall letters have the same say, and without them capitals or digits are asked. */
function overall(all: [ch: string, v: number][]): number {
  const of = (chars: string) => median(all.filter(([ch]) => chars.includes(ch)).map(([, v]) => v)), both = [of(SMALL), of(TALL)].filter((v) => v > 0);
  return both.length ? both.reduce((a, b) => a * b) ** (1 / both.length) : of(ZONES[2]) || of(ZONES[3]) || 1;
}

/** The letters a person wrote, measured from their ink alone, as a photo has no pen strokes. */
export function read(letters: Letter[], styles: Styles): Hand | null {
  const own = letters.filter((l) => l.source !== "suggested" && l.ink.length && styles.ways.has(l.ch));
  // What may be another letter or half of one is left out while there is enough to go by, unless the person said it is right.
  const clear = own.filter((l) => l.sure >= 1 || !l.flags?.some((f) => f === "unsure" || f === "cut-off")), use = clear.length > 4 ? clear : own;
  if (!use.length) return null;
  const pens = use.map((l) => penWidth(l.ink)), usual = use.map((l) => boxOf(styles.ways.get(l.ch)![0].at));
  // The middle of the pen turned half a pen inside the edge of the ink.
  const ends = use.map((l, i) => { const { y, h } = bounds(l.ink); return { foot: y + pens[i] / 2, top: y + h - pens[i] / 2 }; });
  const floor = median(ends.filter((_, i) => Math.abs(usual[i].y0) < 1).map((e) => e.foot)) || 0;
  // How high the letters reach gives their size well enough to see which way each is written. Whole letters then give it better.
  const rough = overall(use.map((l, i) => [l.ch, (ends[i].top - floor) / usual[i].y1])), near = use.flatMap((l, i): Known[] => {
    const at = few(spine(l.ink, pens[i]), 64).map((v, k) => (k % 2 ? v - floor : v) / rough), fits = styles.ways.get(l.ch)!.map((way) => ({ way, ...stretchOnto(way.at, at) })), best = fits.reduce((a, b) => (b.miss < a.miss ? b : a));
    // The centre line of a round dot can shrink to nothing, and then there is no distance at all.
    return !(best.miss <= ODD) ? [] : [{ ch: l.ch, at, ...best }];
  });
  const more = overall(near.map((k) => [k.ch, k.s.high / styles.usual.high])), size = rough * more, wide = more * styles.usual.wide, high = more * styles.usual.high;
  const known = near.map((k) => ({ ...k, at: k.at.map((v) => v / more), s: { wide: k.s.wide / wide, lean: k.s.lean / wide, rise: k.s.rise / high, high: k.s.high / high } }));
  // A bar or a loop can be seen in any letter, even one that is not good for measuring because something hangs on to it.
  const habits = own.map((l) => ({ ch: l.ch, has: habitOf(l.ch, l.ink.map((ring) => ring.map(([x, y]): Vec => [x / size, (y - floor) / size]))) }));
  return { known, habits, pen: median(pens), size, floor };
}
/**
 * A letter further than this from every usual way of writing it was misread, cut wrongly or is a slip, and says nothing
 * about the rest. In the 40 training writers 91 % of right letters pass, and 16 % of those that are really another one.
 */
const ODD = 30;
const few = (p: Vec[], most: number): Cloud => cloud(p.filter((_, i) => Math.floor((i * most) / p.length) !== Math.floor(((i - 1) * most) / p.length)));

/** How the person would stretch the usual letters, for characters they have not written. */
function stretches({ known }: Hand, wanted: string[], { spread }: Styles): Stretch[] {
  const by = new Map<string, Known[]>();
  for (const k of known) by.set(k.ch, [...(by.get(k.ch) ?? []), k]);
  const parts = PARTS.map((part) => {
    const usual = part === "wide" || part === "high" ? 1 : 0;
    const off = [...by].map(([ch, list]) => ({ ch, count: list.length, off: list.reduce((sum, k) => sum + clamp(k.s[part] - usual, -0.6, 0.6), 0) / list.length }));
    return guess(off, wanted, spread[part]).map((v) => usual + v);
  });
  return wanted.map((_, i) => ({ wide: parts[0][i], lean: parts[1][i], rise: parts[2][i], high: parts[3][i] }));
}

/** The way to write a character that goes with the habits seen in the others of its group. */
function wayOf(ch: string, { habits }: Hand, styles: Styles): Way {
  const ways = styles.ways.get(ch)!, group = HABITS.find((g) => g.includes(ch)), seen = habits.filter((h) => group?.includes(h.ch)), has = seen.filter((h) => h.has).length * 2 > seen.length;
  return (seen.length && ways.find((w) => w.habit === has)) || ways[0];
}

/** Shapes that are the same large and small, and how far to go from the usual letter towards the person's own one of the other size. */
const PULL: Record<string, number> = { k: 0.45, p: 0.35, s: 0.4, v: 0.2, w: 0.45, x: 0.4, z: 0.45 };
/** The usual letter bent towards the person's own twin of it: their X is much like their x. */
function likeTwin(ch: string, usual: Way, { known }: Hand, styles: Styles): Way {
  const low = ch.toLowerCase(), pull = PULL[low], twin = known.filter((k) => k.ch !== ch && k.ch.toLowerCase() === low).sort((a, b) => a.miss - b.miss)[0];
  // The arms of a K reach as high as its stem. A k bent towards it would be one.
  if (!pull || !twin || ch === "k") return usual;
  const mine = boxOf(twin.at), fits = styles.ways.get(ch)!.filter((w) => w.habit === usual.habit).map((way) => {
    const b = boxOf(way.at), s = { wide: (b.x1 - b.x0) / (mine.x1 - mine.x0), lean: 0, rise: 0, high: (b.y1 - b.y0) / (mine.y1 - mine.y0) }, big = stretched(twin.at, s), lay = stretchOnto(big, way.at);
    return { way, ...bend(way.at, way.stroke, stretched(big, lay.s, lay.dx, lay.dy)) };
  });
  // A rarer way of writing it has to fit clearly better to be chosen.
  const cost = (f: (typeof fits)[0]) => f.gap - Math.log(f.way.share), { way, at, gap } = fits.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return gap > 14 ? usual : { ...way, at: way.at.map((v, i) => v + pull * (at[i] - v)) };
}

/** Capitals and digits reach about the same height in running text. Written in boxes of their own, as in the data, C, O and U are often lower. */
function level(ch: string, at: Cloud): Cloud {
  const { y0, y1 } = boxOf(at), k = /[A-Z0-9]/.test(ch) ? clamp(y1 - y0, 540, 690) / (y1 - y0) : 1;
  return at.map((v, i) => (i % 2 ? k * v : v));
}

/** Capitals and digits are at least this high next to the person's b, d, h, k and l, or next to their small letters. */
const NEXT_TO = { tall: 0.82, small: 1.39 };
/**
 * From small letters alone the capitals come out too low, because small letters vary more in height than capitals do.
 * Someone who wrote no capital and no digit gets them as high as most people write them next to such small letters.
 */
function raise(letters: Letter[], heights: number[]): number {
  const own = letters.filter((l) => l.source !== "suggested" && l.ink.length), high = (chars: string) => median(own.filter((l) => chars.includes(l.ch)).map((l) => { const { y, h } = bounds(l.ink); return y + h; }));
  if (!heights.length || own.some((l) => /[A-Z0-9]/.test(l.ch))) return 1;
  return clamp((NEXT_TO.tall * high(TALL) || NEXT_TO.small * high(SMALL) || 0) / median(heights), 1, 1.5);
}

/** A smooth path through a few points (centripetal Catmull-Rom, which never overshoots between points far apart). */
function through(p: Vec[]): Vec[] {
  const beyond = (a: Vec, b: Vec): Vec => [2 * a[0] - b[0], 2 * a[1] - b[1]], q = [beyond(p[0], p[1]), ...p, beyond(p[p.length - 1], p[p.length - 2])], out: Vec[] = [p[0]];
  for (let i = 1; i < q.length - 2; i++) {
    const long = dist(q[i], q[i + 1]), t1 = Math.sqrt(dist(q[i - 1], q[i])), t2 = t1 + Math.sqrt(long), t3 = t2 + Math.sqrt(dist(q[i + 1], q[i + 2])), steps = Math.ceil(long / 12);
    const mix = (a: Vec, b: Vec, ta: number, tb: number, t: number): Vec => (tb > ta ? [lerp(a[0], b[0], (t - ta) / (tb - ta)), lerp(a[1], b[1], (t - ta) / (tb - ta))] : a);
    for (let s = 1; s <= steps; s++) {
      const t = lerp(t1, t2, s / steps), a = mix(q[i - 1], q[i], 0, t1, t), b = mix(q[i], q[i + 1], t1, t2, t), c = mix(q[i + 1], q[i + 2], t2, t3, t);
      out.push(mix(mix(a, b, 0, t2, t), mix(b, c, t1, t3, t), t1, t2, t));
    }
  }
  return out;
}

/**
 * Letters the person has not written, in their style: the usual way of writing each one, stretched and leaned the way
 * this person does it, bent towards their own ink where they wrote the same shape in another size, and drawn with their
 * pen. `sure` says how close such a letter usually comes: 1 is as close as their own second try, a stranger's letter has
 * about 0.55. It is measured per character; how well one certain person is met cannot be told in advance.
 */
export function suggestLetters(letters: Letter[], wanted: string[], styles: Styles): Letter[] {
  const hand = read(letters, styles), chars = [...new Set(wanted)].filter((ch) => styles.ways.has(ch));
  if (!hand) return [];
  const { pen, size, floor } = hand, how = stretches(hand, chars, styles);
  const drafts = chars.map((ch, i) => { const { at, stroke } = likeTwin(ch, wayOf(ch, hand, styles), hand, styles); return { ch, stroke, points: stretched(level(ch, at), how[i]) }; });
  const up = raise(letters, drafts.filter((d) => /[A-Z0-9]/.test(d.ch)).map((d) => { const { y0, y1 } = boxOf(d.points); return (y1 - y0) * size + pen; }));
  return drafts.map(({ ch, stroke, points }): Letter => {
    const k = /[A-Z0-9]/.test(ch) ? up : 1, paths: Vec[][] = [];
    stroke.forEach((s, p) => (paths[s] ??= []).push([points[2 * p] * size * k, points[2 * p + 1] * size * k + floor]));
    const { ink, dx } = strokesToInk(paths.map(through), pen);
    return { id: `suggested-${ch}`, ch, source: "suggested", sure: styles.close.get(ch)!, ink, pen, strokes: paths.map((s) => through(s).map(([x, y]): Vec => [x + dx, y])) };
  });
}
