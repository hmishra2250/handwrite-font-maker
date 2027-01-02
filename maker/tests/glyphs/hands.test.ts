import { describe, expect, it } from "vitest";
import { buildSpec } from "@/lib/glyphs";
import { choose } from "@/lib/glyphs/choose";
import { compileFont } from "@/lib/font";
import { bounds, penWidth } from "@/lib/pen/geom";
import { draw } from "@/lib/glyphs/draw";
import { COPY_LINES } from "@/lib/lines";
import { readText, type Alignment, type Look } from "@/lib/photo/align";
import { CLASSES, NOT_A_LETTER } from "@/lib/photo/classes";
import type { Pieces } from "@/lib/photo/pieces";
import { heed, reclaim } from "@/lib/photo/slips";
import { DEFAULTS, type FontSpec, type GlyphSpec, type Letter } from "@/lib/types";
import { change, letter, LETTERS, person, project } from "./person";

/** Hands and slips that once gave a broken or an ugly font. */
const glyphOf = (spec: FontSpec, ch: string): GlyphSpec => spec.glyphs.find((g) => g.codes.includes(ch.codePointAt(0)!))!;
const box = (g: GlyphSpec) => bounds(g.outline.map((c) => c.flat()));
const settings = { ...DEFAULTS, vary: false };
const from = (page: string, l: Letter): Letter => ({ ...l, id: `${page}-${l.id}`, from: { page, box: { x: 0, y: 0, w: 1, h: 1 } } });

describe("an unusual hand", () => {
  it("one glyph far too large for a font does not spoil the file", async () => {
    const spec = buildSpec(project(person(1)), "Regular", "abc "), b = glyphOf(spec, "b");
    b.outline = b.outline.map((c) => c.map((q) => q.map(([x, y]) => [x * 200, y]) as typeof q));
    expect((await compileFont(spec, "ttf")).length).toBeGreaterThan(1000);
  });
  it("a full stop that floats far above the line gives no glyph without a size", () => {
    const letters = person(1).map((l) => (l.ch === "." ? { ...l, ink: l.ink.map((r) => r.map(([x, y]): [number, number] => [x, y + 2600])) } : l));
    for (const g of buildSpec(project(letters, { settings })).glyphs) expect([g.advance, ...g.outline.flat(3)].every(Number.isFinite), g.name).toBe(true);
  });
  it("keeps the pen of the larger page when a second page has another one, and brings its letters to that pen", () => {
    const thick = (ch: string): Letter => ({ ...letter(ch), ink: draw(`t${ch}`, [[[20, 430], [20, 0]], [[20, 280], [140, 430], [250, 250], [250, 0]]], 96).ink });
    const first = person(1, LETTERS.filter((c) => /[a-z]/.test(c))).map((l) => from("p1", l)), second = [..."abcdefghijklmn"].map((c) => from("p2", thick(c)));
    const alone = choose(project(first, { settings })), both = choose(project([...first, ...second], { settings }));
    expect(both.pen).toBe(alone.pen);
    // The thick n of the second page is used, as thin as the rest.
    const spec = buildSpec(project([...first, ...second], { settings: { ...settings, neat: 0 }, main: { n: "p2-n0" } }), "Regular", "n"), n = glyphOf(spec, "n").outline.map((c) => c.map((q) => q[0]));
    expect(penWidth(n)).toBeLessThan(70);
  });
  it("puts the accent of á above the a, also when the a came out as tall as a d", () => {
    const tall = person(1).map((l) => (l.ch === "a" ? { ...l, ink: change(l.ink, ([x, y]) => [x, y * 1.45]) } : l)), spec = buildSpec(project(tall, { settings: { ...settings, neat: 0 } }), "Regular", "aáà"), a = box(glyphOf(spec, "a")), á = box(glyphOf(spec, "á"));
    expect(á.y + á.h).toBeGreaterThan(a.y + a.h + 40);
    expect(á.w).toBeLessThan(a.w * 1.25);
  });
  it("takes the dot off an i even where the two have run together", () => {
    const joined = person(1).map((l) => (l.ch === "i" ? { ...l, ink: draw("ij", [[[20, 640], [20, 100], [60, 0]]], 60).ink } : l)), spec = buildSpec(project(joined, { settings }), "Regular", "iıx"), x = box(glyphOf(spec, "x"));
    expect(box(glyphOf(spec, "ı")).h).toBeLessThan(1.25 * x.h);
  });
  it("lets long tails hang below their neighbours instead of tearing a word apart", () => {
    const long = person(1).map((l) => (/[gjy]/.test(l.ch) ? { ...l, ink: change(l.ink, ([x, y]) => [y < 0 ? x - Math.abs(y) * 0.9 : x, y]) } : l)), spec = buildSpec(project(long, { settings }), "Regular", "nogj");
    const kern = (a: string, b: string) => spec.kerning.find((k) => k.left === glyphOf(spec, a).name && k.right === glyphOf(spec, b).name)?.by ?? 0;
    /** The gap between what stands on the line. */
    const gap = (a: string, b: string) => { const at = (g: GlyphSpec) => g.outline.flat(2).filter((p) => p[1] > 40).map((p) => p[0]), A = glyphOf(spec, a); return A.advance + kern(a, b) + Math.min(...at(glyphOf(spec, b))) - Math.max(...at(A)); };
    for (const [a, b] of ["ng", "nj", "og", "gg"]) expect(gap(a, b), a + b).toBeLessThan(2.4 * gap("n", "n"));
  });
});

/** A row of marks, one piece each, 60 apart; `seen` is what the reader sees in each, and how certainly. Marks beyond the text are left over. */
function row(text: string, seen: [string, number][], at: number[], size = 60) {
  const t = readText([text]), list = seen.map((_, i) => ({ id: i + 1, x0: i * 60, x1: i * 60 + 40, y0: 0, y1: 60, line: 0, size: 100, prev: i, next: i + 1 < seen.length ? i + 2 : 0, mid: i * 60 + 20 })), p = { list, lines: 1 } as unknown as Pieces;
  const look: Look = (groups) => Float32Array.from(groups.flatMap(([i]) => { const [ch, sure] = seen[i - 1], out = Array(NOT_A_LETTER + 1).fill(0.0001); out[CLASSES.indexOf(ch as never)] = sure; return out; }));
  const a = { cost: 0, left: seen.map((_, i) => i + 1).filter((i) => !at.includes(i)), lines: [{ base: () => 60, xHeight: 40, sure: true }], matches: at.map((i, n) => ({ at: n, ch: t.chars[n].ch, pieces: [i], line: 0, chance: seen[i - 1][0] === t.chars[n].ch ? seen[i - 1][1] : 0.0001, whole: 1, place: 1, belief: 1 })) } as Alignment;
  const say = (r: Alignment) => r.matches.map((m) => `${m.ch}${m.pieces.join("+")}${m.odd ? "?" : ""}`).join(" ");
  return { heeded: () => say(heed(p, a, t, look)), reclaimed: () => say(reclaim(p, a, t, look, size)) };
}
describe("slips of the pen", () => {
  it("a sentence that begins with a capital does not make that the small letter", () => {
    expect(row("t h t", [["T", 0.9], ["h", 0.9], ["t", 0.9]], [1, 2, 3]).heeded()).toBe("h2 t3");
  });
  it("the right letter written next to a crossed-out one takes its place", () => {
    const text = "D E F G", out = row(text, [["D", 0.9], ["#", 0.3], ["E", 0.95], ["F", 0.9], ["G", 0.9]], [1, 2, 4, 5]).reclaimed();
    expect(out).toMatch(/^D1\?? E3\? F4 G5$/);
  });
});

it("nobody is asked to copy a character twice by mistake: the lines hold every character of the font", () => {
  expect(new Set(COPY_LINES.join("").replace(/ /g, "")).size).toBe(80);
});
