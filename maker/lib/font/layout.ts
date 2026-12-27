import type { FontSpec } from "../types";
import { pack, tag, type Block } from "./bytes";

/** `marks` is set for rules about accents. All others look past them, as accents sit on letters without taking their place. */
type Lookup = { type: number; subtables: Block[]; marks?: true };
type Feature = { tag: string; lookups: number[]; params?: Block };
export type Layout = {
  tables: Record<string, Uint8Array>;
  /** The longest run of glyphs that any rule takes together. */
  reach: number;
  /** Names for the stylistic sets, by name id. */
  names: [id: number, text: string][];
};

/** How far back a letter looks for its own last use. Further apart, two equal letters no longer catch the eye. */
const LOOK_BACK = 12;
const SETS = ["Second writing", "Third writing", "Fourth writing", "Fifth writing"], FIRST_NAME = 256;
const SKIP_MARKS = 8;
/** Accents that are typed after a letter and sit on it. */
export const isMark = (codes: number[]) => codes.length > 0 && /^[\p{Mn}\p{Me}]$/u.test(String.fromCodePoint(codes[0]));

/** The rules that make a font more than a row of pictures: taking turns, ligatures, kerning and accents. */
export function layout(spec: FontSpec): Layout {
  const { glyphs } = spec, ids = new Map(glyphs.map((g, i) => [g.name, i])), id = (name: string) => ids.get(name) ?? -1;
  const marks = glyphs.flatMap((g, i) => (isMark(g.codes) && g.anchor ? [i] : []));
  const text = glyphs.flatMap((g) => g.codes.map((c) => String.fromCodePoint(c))).join("");
  const scripts = ["DFLT", ...(/\p{Script=Cyrillic}/u.test(text) ? ["cyrl"] : []), ...(/\p{Script=Greek}/u.test(text) ? ["grek"] : []), "latn"];

  const subs: Lookup[] = [], subFeatures: Feature[] = [], names: Layout["names"] = [];
  let reach = 1;
  const add = (lookup: Lookup) => subs.push(lookup) - 1;

  // An i or j loses its dot under an accent.
  const typed = (ch: string) => glyphs.findIndex((g) => g.codes.includes(ch.codePointAt(0)!));
  const dotless = ["iı", "jȷ"].map((pair) => [...pair].map(typed)).filter(([a, b]) => a > 0 && b > 0).sort((a, b) => a[0] - b[0]);
  const above = marks.filter((i) => glyphs[i].anchor!.top);
  if (dotless.length && above.length) {
    const swap = add(single(dotless));
    subFeatures.push({ tag: "ccmp", lookups: [add({ type: 6, marks: true, subtables: [[3, 0, 1, coverage(dotless.map(([a]) => a)), 1, coverage(above), 1, 0, swap]] })] });
    reach = 2;
  }

  // Ligatures come before the turns, so that they see the letters as typed.
  const ligatures = spec.ligatures.map((l) => ({ from: l.from.map(id), to: id(l.to) })).filter((l) => l.from.length > 1 && l.to >= 0 && l.from.every((g) => g >= 0));
  if (ligatures.length) {
    const firsts = [...new Set(ligatures.map((l) => l.from[0]))].sort((a, b) => a - b);
    const sets = firsts.map((first): Block => {
      const mine = ligatures.filter((l) => l.from[0] === first).sort((a, b) => b.from.length - a.from.length);
      return [mine.length, ...mine.map(({ from, to }): Block => [to, from.length, ...from.slice(1)])];
    });
    subFeatures.push({ tag: "liga", lookups: [add({ type: 4, subtables: [[1, coverage(firsts), sets.length, ...sets]] })] });
    reach = Math.max(reach, ...ligatures.map((l) => l.from.length));
  }

  const turns = Object.entries(spec.alternates).map(([name, others]) => [id(name), ...others.map(id).filter((g) => g >= 0)]).filter((all) => all[0] >= 0 && all.length > 1).sort((a, b) => a[0] - b[0]);
  if (turns.length) {
    // By hand: each writing as a stylistic set, for Word and others, and all of them as alternates, for design programs.
    const most = Math.min(SETS.length, Math.max(...turns.map((all) => all.length)) - 1);
    const nth = Array.from({ length: most }, (_, i) => add(single(turns.filter((all) => all[i + 1]).map((all) => [all[0], all[i + 1]]))));
    nth.forEach((lookup, i) => {
      names.push([FIRST_NAME + i, SETS[i]]);
      subFeatures.push({ tag: `ss0${i + 1}`, lookups: [lookup], params: [0, FIRST_NAME + i] });
    });
    subFeatures.push({ tag: "salt", lookups: [add({ type: 3, subtables: [[1, coverage(turns.map((all) => all[0])), turns.length, ...turns.map((all): Block => [all.length - 1, ...all.slice(1)])]] })] });

    // By itself: a letter finds its own last use and takes the writing after that one. Each letter has its own small
    // set of rules, in which every other glyph is "class 0", so the turns carry on across words and punctuation.
    const count = turns.reduce((n, all) => n + Math.min(most, all.length - 1), 0), back = Math.max(4, Math.min(LOOK_BACK, Math.floor(3500 / count)));
    const rules = turns.map((all): Block => {
      const writings = all.slice(0, most + 1), classes = classDef(writings.map((g, i) => [g, i + 1]));
      const set = Array.from({ length: back }, (_, gap) => writings.slice(0, -1).map((_, i): Block => [gap + 1, ...Array(gap).fill(0), i + 1, 1, 0, 1, 0, nth[i]])).flat();
      return [2, coverage([all[0]]), classes, classes, classes, 2, 0, [set.length, ...set]];
    });
    const lookups = [add({ type: 6, subtables: rules })], space = typed(" ");
    // Browsers lay out word by word, starting afresh each time, unless a rule names the space. This one does nothing else.
    if (space > 0) lookups.push(add({ type: 6, subtables: [[3, 0, 1, coverage([space]), 0, 0]] }));
    subFeatures.push({ tag: "calt", lookups });
  }

  const places: Lookup[] = [], placeFeatures: Feature[] = [], pairs = kerning(spec, id);
  if (pairs.size) {
    placeFeatures.push({ tag: "kern", lookups: [places.push({ type: 2, subtables: pairTables(pairs) }) - 1] });
    reach = Math.max(reach, 2);
  }
  if (marks.length) {
    const lookups = (["top", "bottom"] as const).flatMap((side) => {
      const on = (list: number[]) => list.filter((i) => glyphs[i].anchor?.[side]), mine = on(marks), bases = on([...glyphs.keys()].filter((i) => !marks.includes(i)));
      const anchor = (i: number): Block => [1, ...glyphs[i].anchor![side]!.map(Math.round)];
      if (!mine.length || !bases.length) return [];
      return [places.push({ type: 4, marks: true, subtables: [[1, coverage(mine), coverage(bases), 1, [mine.length, ...mine.flatMap((i) => [0, anchor(i)])], [bases.length, ...bases.map(anchor)]]] }) - 1];
    });
    if (lookups.length) placeFeatures.push({ tag: "mark", lookups });
  }

  const tables: Layout["tables"] = {};
  if (subs.length) tables.GSUB = table(scripts, subFeatures, subs, 7);
  if (places.length) tables.GPOS = table(scripts, placeFeatures, places, 9);
  if (subs.length || places.length) {
    const kinds = new Map<number, number>(glyphs.map((_, i) => [i, 1]));
    for (const l of ligatures) kinds.set(l.to, 2);
    glyphs.forEach((g, i) => isMark(g.codes) && kinds.set(i, 3));
    tables.GDEF = pack([1, 0, classDef([...kinds].slice(1)), 0, 0, 0]);
  }
  return { tables, reach, names };
}

/** Kerning by glyph number: left, then right. The first value given for a pair counts, as programs do. */
export function kerning(spec: FontSpec, id: (name: string) => number): Map<number, Map<number, number>> {
  const out = new Map<number, Map<number, number>>();
  for (const { left, right, by } of spec.kerning) {
    const l = id(left), r = id(right), value = Math.max(-0x8000, Math.min(0x7fff, Math.round(by)));
    if (l < 0 || r < 0 || !value) continue;
    const row = out.get(l) ?? new Map<number, number>();
    if (!row.has(r)) row.set(r, value);
    out.set(l, row);
  }
  return out;
}

/** A short distance only reaches 64 KB, so long lists of pairs are dealt out over several tables. */
function pairTables(pairs: Map<number, Map<number, number>>): Block[] {
  const groups: [number, Map<number, number>][][] = [[]];
  let size = 0;
  for (const row of [...pairs].sort((a, b) => a[0] - b[0])) {
    const bytes = 6 + 4 * row[1].size;
    if (size + bytes > 60000) [size] = [0, groups.push([])];
    size += bytes;
    groups.at(-1)!.push(row);
  }
  return groups.map((rows) => [1, coverage(rows.map(([left]) => left)), 4, 0, rows.length, ...rows.map(([, row]): Block => [row.size, ...[...row].sort((a, b) => a[0] - b[0]).flat()])]);
}

const single = (swaps: number[][]): Lookup => ({ type: 1, subtables: [[2, coverage(swaps.map(([from]) => from)), swaps.length, ...swaps.map(([, to]) => to)]] });

/** Runs of numbers that follow each other. */
function runs(sorted: number[]): [from: number, to: number][] {
  const out: [number, number][] = [];
  for (const g of sorted) if (out.length && out.at(-1)![1] === g - 1) out.at(-1)![1] = g; else out.push([g, g]);
  return out;
}
/** A sorted list of glyphs, in whichever of the two forms is shorter. */
function coverage(ids: number[]): Block {
  const spans = runs(ids);
  if (spans.length * 3 >= ids.length) return [1, ids.length, ...ids];
  let index = 0;
  return [2, spans.length, ...spans.flatMap(([from, to]) => [from, to, (index += to - from + 1) - (to - from + 1)])];
}
/** Glyphs with a class each, by glyph number. */
function classDef(classes: [glyph: number, kind: number][]): Block {
  const kinds = [...new Set(classes.map(([, k]) => k))], spans = kinds.flatMap((k) => runs(classes.filter((c) => c[1] === k).map(([g]) => g).sort((a, b) => a - b)).map(([from, to]) => [from, to, k]));
  return [2, spans.length, ...spans.sort((a, b) => a[0] - b[0]).flat()];
}

/** A whole GSUB or GPOS table. When it outgrows short distances, every subtable moves behind a long one (`far` type). */
function table(scripts: string[], features: Feature[], lookups: Lookup[], farType: number): Uint8Array {
  const sorted = features.sort((a, b) => (a.tag < b.tag ? -1 : 1)), script: Block = [[0, 0xffff, sorted.length, ...sorted.keys()], 0];
  const build = (far: boolean): Block => [
    1, 0,
    [scripts.length, ...scripts.flatMap((s) => [...tag(s), script])],
    [sorted.length, ...sorted.flatMap((f): Block => [...tag(f.tag), [f.params ?? 0, f.lookups.length, ...f.lookups]])],
    [lookups.length, ...lookups.map(({ type, subtables, marks }): Block => [far ? farType : type, marks ? 0 : SKIP_MARKS, subtables.length, ...(far ? subtables.map((s): Block => [1, type, { far: s }]) : subtables)])],
  ];
  try {
    return pack(build(false));
  } catch {
    return pack(build(true));
  }
}
