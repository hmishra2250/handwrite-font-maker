import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bounds, median, resample } from "@/lib/pen/geom";
import { habitOf, HABITS } from "@/lib/suggest/habits";
import { cloud, match, stretchOnto, type Cloud, type Stretch } from "@/lib/suggest/stretch";
import { loadStyles, read, type Styles } from "@/lib/suggest";
import type { Letter, Vec } from "@/lib/types";
import { pack, extentOf } from "./pack";
import { asShown, FIXTURES, readPeople, withoutInk, type Person } from "./people";
import { path as pathOf, register, sample, strokesOf, type Fit, type Path } from "./register";

export const LOWER = "abcdefghijklmnopqrstuvwxyz", UPPER = LOWER.toUpperCase(), DIGITS = "0123456789", MARKS = ".,;:?!'\"()%-@$€<>";
/** People size these four kinds of characters separately. */
const KINDS = [LOWER, UPPER, DIGITS, MARKS];

/** One way of writing a character, and everybody who writes it that way, described by the same points in the same order. `habit`: with the bar or the loop of its group. */
type Variant = { habit: boolean; stroke: Uint8Array; mean: Cloud; members: { person: number; take: number; at: Cloud }[] };
export type Atlas = {
  ids: string[];
  variants: Map<string, Variant[]>;
  /** By character, person and writing: how it stretches the average of the way it is written. */
  stretch: Map<string, Stretch[][]>;
  /** In the same order: how far each writing spreads, sideways and upwards. */
  extent: Map<string, [number, number][][]>;
  /** What the app's own measuring makes of the usual one of these people, see `Styles`. */
  usual: Styles["usual"];
};

const SAME: Stretch = { wide: 1, lean: 0, rise: 0, high: 1 };
/** The letter as it would look without the person's own stretch. */
const undo = (strokes: Vec[][], s: Stretch): Vec[][] => {
  const det = s.wide * s.high - s.lean * s.rise;
  return strokes.map((t) => t.map(([x, y]): Vec => [(s.high * x - s.lean * y) / det, (s.wide * y - s.rise * x) / det]));
};
/** About `count` points spread evenly over all strokes. */
const evenly = (strokes: Vec[][], count: number): Cloud => {
  const long = strokes.flatMap((s) => s.slice(1).map((p, i) => Math.hypot(p[0] - s[i][0], p[1] - s[i][1]))).reduce((a, b) => a + b, 0);
  return cloud(strokes.flatMap((s) => resample(s, Math.max(3, long / count))));
};

const mean = (list: Cloud[]): Cloud => list[0].map((_, i) => list.reduce((s, c) => s + c[i], 0) / list.length);
const good = (f: Fit) => f.gap < 11 && f.far < 50 && f.broken < 0.13;

/** Which of some writings is most like all the others, once centred. */
function middleOne(list: Cloud[]): number {
  const n = list.length, cost = new Float64Array(n), into = new Int32Array(400);
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
    const d = match(list[i], list[j], into) + match(list[j], list[i], into);
    cost[i] += d;
    cost[j] += d;
  }
  return cost.indexOf(Math.min(...cost));
}

type Writing = { person: number; take: number; strokes: Vec[][] };
/** Sorts writings of one character into ways of writing it. Writings that fit none are left out as slips. */
function variantsOf(all: Writing[], step: number, most = 4, fewest = 4): Omit<Variant, "habit">[] {
  const writings = all.map((w) => w.strokes), to = writings.map(sample), rough = writings.map((w) => {
    const b = bounds(w);
    return evenly(w.map((s) => s.map(([x, y]): Vec => [x - b.x - b.w / 2, y - b.y - b.h / 2])), 40);
  });
  const left = new Set(writings.keys()), templates: Path[] = [];
  while (left.size >= fewest && templates.length < most) {
    const list = [...left], first = list[middleOne(list.map((i) => rough[i]))];
    let t = pathOf(writings[first], step), members: number[] = [];
    for (let round = 0; round < 3; round++) {
      const fits = list.map((i) => register(t, to[i])), ok = fits.filter(good);
      members = list.filter((_, k) => good(fits[k]));
      // The average of everyone who fits becomes the next template, so it does not matter much whose letter came first.
      if (members.length < fewest) break;
      t = pathOf(strokesOf(mean(ok.map((f) => f.at)), t.stroke), step);
    }
    if (members.length >= fewest) {
      templates.push(t);
      members.forEach((i) => left.delete(i));
    } else left.delete(first);
  }
  const out = templates.map((t): Omit<Variant, "habit"> => ({ stroke: t.stroke, mean: t.at, members: [] }));
  // Everyone goes to the way that suits them best, and of two that suit, to the simpler one.
  to.forEach((w, i) => {
    const fits = templates.map((t) => register(t, w)), cost = fits.map((f, n) => (good(f) ? f.gap + 60 * f.broken + templates[n].stroke.length / 20 : Infinity)), k = cost.indexOf(Math.min(...cost));
    if (cost[k] < Infinity) out[k].members.push({ person: all[i].person, take: all[i].take, at: fits[k].at });
  });
  const kept = out.filter((v) => v.members.length >= 3).sort((a, b) => b.members.length - a.members.length);
  for (const v of kept) v.mean = mean(v.members.map((m) => m.at));
  return kept;
}

/** How a writing stretches the average letter, by the way of writing that suits it best. */
const stretchOf = (variants: Variant[], strokes: Vec[][]): Stretch => variants.map((v) => stretchOnto(v.mean, evenly(strokes, 60))).reduce((a, b) => (b.miss < a.miss ? b : a)).s;

/** Sorts everybody's letters into ways of writing. Takes a minute or two. */
function buildAtlas(people: Person[]): Omit<Atlas, "usual"> {
  const chars = KINDS.join(""), kindOf = (ch: string) => KINDS.findIndex((k) => k.includes(ch)), own = people.map(() => KINDS.map(() => SAME));
  let variants: Atlas["variants"] = new Map(), stretch: Atlas["stretch"] = new Map();
  const writings = (ch: string) => people.flatMap((p, person) => p.letters.get(ch)!.map((l, take): Writing => ({ person, take, strokes: undo(l.strokes!, own[person][kindOf(ch)]) })));
  const stretches = (ch: string) => people.map((p) => p.letters.get(ch)!.map((l) => stretchOf(variants.get(ch)!, l.strokes!)));
  // Average letters need everyone's own size and lean taken out, and those are measured against average letters: twice round is enough.
  for (let round = 0; round < 2; round++) {
    variants = new Map([...chars].map((ch) => [ch, variantsOf(writings(ch), 30).map((v) => ({ ...v, habit: false }))]));
    stretch = new Map([...chars].map((ch) => [ch, stretches(ch)]));
    KINDS.forEach((kind, k) => {
      for (const part of ["wide", "lean", "rise", "high"] as const) {
        const rows = [...kind].map((ch) => stretch.get(ch)!.map((list) => list.map((s) => s[part]))), usual = rows.map((row) => median(row.flat()));
        people.forEach((_, i) => (own[i][k] = { ...own[i][k], [part]: median(rows.flatMap((row, c) => row[i].map((v) => v - usual[c]))) + SAME[part] }));
      }
    });
  }
  // Letters with and without a bar or a loop are sorted apart, or their average would have half of one.
  for (const ch of HABITS.join("")) {
    const has = (w: Writing) => habitOf(ch, people[w.person].letters.get(ch)![w.take].ink), all = writings(ch);
    variants.set(ch, [false, true].flatMap((habit) => variantsOf(all.filter((w) => has(w) === habit), 30).map((v) => ({ ...v, habit }))));
    stretch.set(ch, stretches(ch));
  }
  return { ids: people.map((p) => p.id), variants, stretch, extent: new Map([...chars].map((ch) => [ch, people.map((p) => p.letters.get(ch)!.map((l) => extentOf(evenly(l.strokes!, 60))))])) };
}

/** Lets the app measure these people from their ink, against averages of the right size, and takes the middle over all letters. */
function usualOf(atlas: Omit<Atlas, "usual">): Styles["usual"] {
  const styles = loadStyles(pack({ ...atlas, usual: { wide: 1, high: 1 } }, new Map())), chars = LOWER + UPPER + DIGITS, seen = new Map([...chars].map((ch) => [ch, [] as Stretch[]]));
  for (const p of readPeople("trn")) {
    const { letters } = asShown(p, LOWER, (l) => l.strokes!), { known, size } = read([...chars].map((ch): Letter => ({ ...letters.get(ch)![0], source: "photo", sure: 1 })), styles)!;
    for (const k of known) seen.get(k.ch)!.push({ ...k.s, wide: k.s.wide * size, high: k.s.high * size });
  }
  const middle = (part: "wide" | "high") => median([...seen.values()].map((list) => median(list.map((s) => s[part]))));
  return { wide: middle("wide"), high: middle("high") };
}

/** The atlas of the 40 training writers, kept next to the test people because making it takes a while. Delete the file to make it again. */
export function loadAtlas(file = path.join(FIXTURES, "../suggest/atlas.json")): Atlas {
  const round = (c: Cloud) => [...c].map((v) => Math.round(v * 10) / 10);
  if (!existsSync(file)) {
    // Everybody at the same size: small letters and tall letters are the ruler, measured along the path of the pen.
    const atlas = buildAtlas(Array.from(readPeople("trn"), (p) => withoutInk(asShown(p, LOWER, (l) => l.strokes!), HABITS.join("")))), { ids, variants, stretch, extent } = atlas;
    writeFileSync(file, JSON.stringify({ ids, usual: usualOf(atlas), stretch: [...stretch], extent: [...extent], variants: [...variants].map(([ch, list]) => [ch, list.map((v) => ({ habit: v.habit, stroke: [...v.stroke], mean: round(v.mean), members: v.members.map((m) => ({ ...m, at: round(m.at) })) }))]) }));
  }
  type Saved = { ids: string[]; usual: Styles["usual"]; stretch: [string, Stretch[][]][]; extent: [string, [number, number][][]][]; variants: [string, { habit: boolean; stroke: number[]; mean: number[]; members: { person: number; take: number; at: number[] }[] }[]][] };
  const saved: Saved = JSON.parse(readFileSync(file, "utf8"));
  return {
    ids: saved.ids, usual: saved.usual, stretch: new Map(saved.stretch), extent: new Map(saved.extent),
    variants: new Map(saved.variants.map(([ch, list]) => [ch, list.map((v) => ({ habit: v.habit, stroke: Uint8Array.from(v.stroke), mean: Float64Array.from(v.mean), members: v.members.map((m) => ({ ...m, at: Float64Array.from(m.at) })) }))])),
  };
}
