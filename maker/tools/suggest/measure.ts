// How close suggested letters come to what people really write.
// node tools/run.mjs tools/suggest/measure.ts [tst|trn] [scenario ...]
//
// Everyone in the set shows only some of their letters, as ink without pen strokes (as if from a photo). The rest is
// suggested and compared with what they really wrote. Two yardsticks: their own second writing (as good as it gets) and
// the same letter by somebody else in the set, picked blindly.
import { readFileSync } from "node:fs";
import { loadStyles, suggestLetters, type Styles } from "@/lib/suggest";
import type { Letter } from "@/lib/types";
import { DIGITS, loadAtlas, LOWER, MARKS, UPPER } from "./atlas";
import { gap, shape, type Shape } from "./gap";
import { pack, RUNNING } from "./pack";
import { asShown, readPeople, withoutInk, type Person } from "./people";

const GROUPS: Record<string, string> = { "small letters": LOWER, capitals: UPPER, digits: DIGITS, marks: MARKS };
export const EVERYTHING = [...LOWER + UPPER + DIGITS + MARKS];

/** What each person shows. A letter that comes up twice in the copied lines is shown twice. */
export const SCENARIOS: Record<string, (seed: number) => { shown: string; twice?: string }> = {
  line: () => ({ shown: LOWER }),
  letters: () => ({ shown: LOWER + UPPER, twice: LOWER }),
  capitals: () => ({ shown: UPPER }),
  hello: () => ({ shown: "helowrd" }),
  gaps: (seed) => ({ shown: [...LOWER + UPPER + DIGITS].filter((_, i) => (i * 7 + seed * 3) % 10 < 7).join("") }),
};

/** One person in one scenario: at the size the app would see them, with only the letters they show, and without pen strokes. */
export function meet(p: Person, { shown, twice = "" }: { shown: string; twice?: string }): { real: Person; letters: Letter[]; wanted: string[] } {
  const real = asShown(p, shown), letters = [...shown].flatMap((ch) => real.letters.get(ch)!.slice(0, twice.includes(ch) ? 2 : 1)).map((l): Letter => ({ id: l.id, ch: l.ch, source: "photo", ink: l.ink, sure: 1 }));
  return { real, letters, wanted: EVERYTHING.filter((ch) => !shown.includes(ch)) };
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
type Row = { who: string; ch: string; sure: number; ours: number; self: number; other: number };

/** One row per suggested letter, and for each person which place the right one takes when their suggestions are held against everybody's real letters. */
export function measure(people: Iterable<Person>, styles: (i: number) => Styles, scenario: string): { rows: Row[]; places: number[]; ms: number } {
  const rows: Row[] = [], places: number[] = [], shapes = new Map<Letter, Shape>();
  let ms = 0;
  // These people wrote small marks larger than the app draws them, on purpose, so marks are compared at the same size.
  const look = (l: Letter) => shapes.get(l) ?? shapes.set(l, shape(l.strokes!.map((s) => s.map(([x, y]) => [x * (RUNNING[l.ch]?.[0] ?? 1), y * (RUNNING[l.ch]?.[0] ?? 1)])))).get(l)!;
  const met = Array.from(people, (p, i) => {
    const { real, letters, wanted } = meet(p, SCENARIOS[scenario](i)), learned = styles(i), start = process.cpuUsage(), made = suggestLetters(letters, wanted, learned), used = process.cpuUsage(start);
    ms += (used.user + used.system) / 1000;
    return { real: withoutInk(real), made: made.map((l) => ({ ...l, ink: [] })) };
  });
  met.forEach(({ real, made }, i) => {
    const total = met.map(() => 0);
    for (const l of made) {
      const mine = shape(l.strokes!), [a, b] = real.letters.get(l.ch)!.map(look), to = met.map((q) => mean(q.real.letters.get(l.ch)!.map((o) => gap(mine, look(o)))));
      to.forEach((g, k) => (total[k] += g));
      rows.push({ who: real.id, ch: l.ch, sure: l.sure, ours: to[i], self: gap(a, b), other: mean([1, 2, 3, 4].map((k) => gap(look(met[(i + k * 3) % met.length].real.letters.get(l.ch)![0]), a))) });
    }
    places.push(total.filter((t) => t < total[i]).length + 1);
  });
  return { rows, places, ms: ms / met.length };
}

/** How far two writings by one person are apart, as a share of how far the suggestion is from them. 1 is as close as their own second try; a stranger's letter has about 0.55. */
export const likeOwn = (rows: Row[], what: "ours" | "other" = "ours") => mean(rows.map((r) => r.self)) / mean(rows.map((r) => r[what]));
/** How much of the way from a stranger's letter to the person's own these suggestions go: 0 to 1. */
const closed = (rows: Row[]) => {
  const self = mean(rows.map((r) => r.self)), other = mean(rows.map((r) => r.other));
  return (other - mean(rows.map((r) => r.ours))) / (other - self);
};

/** Nobody is judged with their own letters among those learned from: the test people get the app's file, the training writers one without them. */
export function stylesFor(set: "trn" | "tst"): (i: number) => Styles {
  if (set === "trn") {
    const atlas = loadAtlas();
    return (i) => loadStyles(pack(atlas, new Map(), i));
  }
  const app = loadStyles(new Uint8Array(readFileSync("public/styles.bin")).buffer);
  return () => app;
}

if (process.argv[1]?.endsWith("measure.ts")) {
  const [first = "trn", ...names] = process.argv.slice(2), set = first as "trn" | "tst", styles = stylesFor(set);
  for (const name of names.length ? names : Object.keys(SCENARIOS)) {
    const { rows, places, ms } = measure(readPeople(set), styles, name);
    console.log(`\n${name}: ${rows.length} letters suggested, ${ms.toFixed(0)} ms of computing per person\n              own 2nd    ours   somebody else   gap closed`);
    for (const [group, chars] of [...Object.entries(GROUPS), ["all", EVERYTHING.join("")]]) {
      const r = rows.filter((x) => chars.includes(x.ch));
      if (r.length) console.log(`${group.padEnd(13)} ${[r.map((x) => x.self), r.map((x) => x.ours)].map((v) => mean(v).toFixed(1).padStart(7)).join(" ")} ${mean(r.map((x) => x.other)).toFixed(1).padStart(12)} ${`${(100 * closed(r)).toFixed(0)}%`.padStart(14)}`);
    }
    console.log(`right person comes first for ${places.filter((x) => x === 1).length} of ${places.length}, usual place ${[...places].sort((a, b) => a - b)[places.length >> 1]}`);
  }
}
