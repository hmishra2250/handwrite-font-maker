import { areaD, FillRule, intersectD } from "clipper2-ts";
import { describe, expect, it } from "vitest";
import { buildSpec } from "@/lib/glyphs";
import { COPY_LINES } from "@/lib/lines";
import { DEFAULTS, type FontSpec, type GlyphSpec, type Project, type Rhythm } from "@/lib/types";
import { dice, person, project } from "./person";

const SMALL = "abcdefghijklmnopqrstuvwxyz", settings = { ...DEFAULTS, vary: false };
const glyph = (spec: FontSpec, ch: string): GlyphSpec => spec.glyphs.find((g) => g.codes.includes(ch.codePointAt(0)!))!;
const ends = (g: GlyphSpec): [number, number] => { const xs = g.outline.flat(2).map((p) => p[0]); return [Math.min(...xs), Math.max(...xs)]; };
/** The gap between the boxes of two letters in a line of text. */
function gapIn(spec: FontSpec): (l: string, r: string) => number {
  const kern = new Map(spec.kerning.map((k) => [`${k.left} ${k.right}`, k.by])), known = new Map(spec.glyphs.filter((g) => g.outline.length).map((g) => [g, ends(g)]));
  return (l, r) => { const a = glyph(spec, l), b = glyph(spec, r); return a.advance - known.get(a)![1] + known.get(b)![0] + (kern.get(`${a.name} ${b.name}`) ?? 0); };
}

describe("learning a person's own spacing", () => {
  // Someone who leaves 100 units between letters, more or less next to certain letters, with a hand that wanders by 25
  // each time, and now and then a gap that was measured wrong.
  const { bell, next } = dice(42), after = new Map([...SMALL].map((c) => [c, 16 * bell()])), before = new Map([...SMALL].map((c) => [c, 16 * bell()])), own = (l: string, r: string) => 100 + after.get(l)! + before.get(r)!;
  const write = (lines: readonly string[]): Rhythm => ({ word: 420, pairs: lines.flatMap((line) => line.split(" ")).flatMap((w) => [...w].slice(1).map((r, i): [string, string, number] => [w[i], r, Math.round(own(w[i], r) + 25 * bell() + (next() < 0.05 ? 150 : 0))])) });
  const off = (p: Project) => { const gap = gapIn(buildSpec(p, "Regular", SMALL)), pairs = [...SMALL].flatMap((l) => [...SMALL].map((r) => Math.abs(gap(l, r) - own(l, r)))); return pairs.reduce((s, v) => s + v, 0) / pairs.length; };
  const letters = person(1);

  it("gives their gaps back from the two sentences everyone copies, and better from more", () => {
    const [none, two, many] = [undefined, write(COPY_LINES.slice(0, 2)), write(Array.from({ length: 12 }, () => COPY_LINES.slice(0, 2)).flat())].map((rhythm) => off(project(letters, { settings, rhythm })));
    expect(two).toBeLessThan(none * 0.65);
    expect(many).toBeLessThan(two);
  });

  it("keeps their usual space between words", () => {
    const spec = buildSpec(project(letters, { settings, rhythm: write(COPY_LINES.slice(0, 2)) }), "Regular", "nm "), gap = gapIn(spec), space = glyph(spec, " ").advance;
    expect(Math.abs(gap("n", "m") + space - 420)).toBeLessThan(40);
  });

  it("does not trust a handful of odd gaps", () => {
    const usual = gapIn(buildSpec(project(letters, { settings }), "Regular", "no"))("n", "o"), odd: Rhythm = { word: 300, pairs: [["n", "o", 400], ["t", "h", -200], ["n", "o", 380]] };
    expect(Math.abs(gapIn(buildSpec(project(letters, { settings, rhythm: odd }), "Regular", "no"))("n", "o") - usual)).toBeLessThan(45);
  });
});

describe("spacing by shape", () => {
  const spec = buildSpec(project(person(2)), "Regular", "abcdefghijklmnopqrstuvwxyzAHILOTVY.,'-é"), gap = gapIn(spec);

  it("lets letters tuck in where there is room, and gives stems more than curves", () => {
    expect(gap("T", "o")).toBeLessThan(gap("H", "o") - 40);
    expect(gap("V", "a")).toBeLessThan(gap("H", "a") - 25);
    expect(gap("r", ".")).toBeLessThan(gap("n", ".") - 25);
    expect(gap("n", "n")).toBeGreaterThan(gap("o", "o") + 15);
  });

  it("never lets letters run into each other, whatever comes next", () => {
    const glyphs = spec.glyphs.filter((g) => g.outline.length && g.name !== ".notdef"), kern = new Map(spec.kerning.map((k) => [`${k.left} ${k.right}`, k.by])), hits: string[] = [];
    const flat = new Map(glyphs.map((g) => [g, g.outline.map((c) => c.flatMap(([a, b, d, e]) => [0, 0.25, 0.5, 0.75].map((t) => { const u = 1 - t, at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * d[k] + t * t * t * e[k]; return { x: at(0), y: at(1) }; })))]));
    for (const a of glyphs) for (const b of glyphs) {
      const dx = a.advance + (kern.get(`${a.name} ${b.name}`) ?? 0);
      if (dx + ends(b)[0] > ends(a)[1]) continue;
      const over = intersectD(flat.get(a)!, flat.get(b)!.map((c) => c.map(({ x, y }) => ({ x: x + dx, y }))), FillRule.NonZero, 2).reduce((s, p) => s + Math.abs(areaD(p)), 0);
      if (over > 5) hits.push(`${a.name} ${b.name}`);
    }
    expect(hits).toEqual([]);
  });
});
