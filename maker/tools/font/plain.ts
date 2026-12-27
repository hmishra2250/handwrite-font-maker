// Font designs for testing the compiler by itself, without the part that designs real fonts.
import { inkToOutline } from "@/lib/font";
import { bounds } from "@/lib/pen/geom";
import type { FontSpec, GlyphSpec, Ink, Outline, Project, Vec } from "@/lib/types";

const hex = (n: number) => n.toString(16).toUpperCase().padStart(4, "0");
export const nameOf = (ch: string) => (/^[A-Za-z]$/.test(ch) ? ch : ch.codePointAt(0)! > 0xffff ? `u${hex(ch.codePointAt(0)!)}` : `uni${hex(ch.codePointAt(0)!)}`);
const shift = (o: Outline, dx: number) => o.map((c) => c.map((q) => q.map(([x, y]) => [x + dx, y]) as typeof q));
const SIDE = 30;

/**
 * A plain design straight from a person's letters: even room either side, every further writing as an alternate, a few
 * kerned pairs, a ligature, and an accent that can be typed after a letter. Also gives the ink behind each glyph.
 */
export function plainFont(project: Project, style: FontSpec["style"] = "Regular"): { spec: FontSpec; inks: Record<string, Ink> } {
  const glyphs: GlyphSpec[] = [
    { name: ".notdef", codes: [], advance: 500, outline: [] },
    { name: "space", codes: [32, 160], advance: 260, outline: [] },
  ], alternates: Record<string, string[]> = {}, inks: Record<string, Ink> = {};
  for (const { ch, ink } of project.letters) {
    const box = bounds(ink), top: Vec = [box.w / 2 + SIDE, Math.max(440, box.h + box.y) + 40], first = nameOf(ch), again = first in inks;
    const name = again ? `${first}.alt${(alternates[first]?.length ?? 0) + 1}` : first;
    if (again) (alternates[first] ??= []).push(name);
    glyphs.push({ name, codes: again ? [] : [ch.codePointAt(0)!], advance: Math.round(box.w + 2 * SIDE), outline: shift(inkToOutline(ink), SIDE), anchor: { top } });
    inks[name] = ink.map((ring) => ring.map(([x, y]) => [x + SIDE, y]));
  }
  const has = (n: string) => glyphs.find((g) => g.name === n), f = has("f"), i = has("i"), quote = has("uni0027");
  if (quote) glyphs.push({ name: "uni0301", codes: [0x301], advance: 0, outline: shift(quote.outline, -quote.advance), anchor: { top: [-quote.advance / 2, bounds(inks.uni0027).y] } });
  if (f && i) glyphs.push({ name: "f_i", codes: [], advance: f.advance + i.advance - 60, outline: [...f.outline, ...shift(i.outline, f.advance - 60)] });
  const kerning = ([["T", "o", -90], ["V", "a", -60], ["A", "V", -80], ["o", "o.alt1", 7], ["uni002E", "space", -20]] as const).map(([left, right, by]) => ({ left, right, by }));
  return { spec: { ...frame, family: project.name, style, weight: style === "Bold" ? 700 : style === "Light" ? 300 : 400, author: "A test person", glyphs, alternates, kerning, ligatures: f && i ? [{ from: ["f", "i"], to: "f_i" }] : [] }, inks };
}
const frame = { ascender: 950, descender: -350, xHeight: 440, capHeight: 700 };

/** A shape with straight and round sides and a hole, for designs that need no person. */
const blob = (x: number, y: number, w: number, h: number): Outline => {
  const k = 0.45, ring = (x0: number, y0: number, x1: number, y1: number): Outline[number] => {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, a = (x1 - x0) * k * 0.6, b = (y1 - y0) * k * 0.6;
    return [[[x1, my], [x1, my + b], [mx + a, y1], [mx, y1]], [[mx, y1], [mx - a, y1], [x0, my + b], [x0, my]], [[x0, my], [x0, my], [mx, y0], [mx, y0]], [[mx, y0], [mx, y0], [x1, my], [x1, my]]];
  };
  const back = (c: Outline[number]) => c.map(([p, q, r, s]) => [s, r, q, p] as typeof c[number]).reverse();
  return [ring(x, y, x + w, y + h), back(ring(x + w * 0.35, y + h * 0.35, x + w * 0.65, y + h * 0.65))];
};

const space: GlyphSpec = { name: "space", codes: [32], advance: 250, outline: [] };
/** A made-up letter, or its `n`th further writing. */
export const letter = (ch: string, n = 0): GlyphSpec => (ch === " " ? space : { name: nameOf(ch) + (n ? `.alt${n}` : ""), codes: n ? [] : [ch.codePointAt(0)!], advance: 420 + 10 * n, outline: blob(30 + n, -5 * n, 360, 460 + 10 * n) });
/** A made-up font of such letters. */
export const font = (family: string, glyphs: GlyphSpec[], more: Partial<FontSpec> = {}): FontSpec => ({ ...frame, family, style: "Regular", weight: 400, glyphs: [{ name: ".notdef", codes: [], advance: 500, outline: [] }, ...glyphs], alternates: {}, kerning: [], ligatures: [], ...more });

/** Fonts that have broken font makers before. */
export function hardCases(): Record<string, FontSpec> {
  const abc = [..." abcdefghijklmnopqrstuvwxyz"].map((c) => letter(c)), tiny = (x: number): Outline[number] => [[[x, 0], [x, 0], [x + 0.3, 0.2], [x + 0.3, 0.2]], [[x + 0.3, 0.2], [x + 0.3, 0.2], [x, 0], [x, 0]]];
  const many = Array.from({ length: 1000 }, (_, i) => String.fromCodePoint(0x4e00 + i)), first200 = many.slice(0, 200);
  return {
    "one letter": font("One", [letter("a")]),
    "one letter in two writings": font("Two", [letter("a"), letter("a", 1)], { alternates: { a: ["a.alt1"] } }),
    "emoji": font("Smile", [space, letter("a"), letter("😀"), letter("❤"), letter("𝒜"), letter("😀", 1)], { alternates: { [nameOf("😀")]: [`${nameOf("😀")}.alt1`] } }),
    "a thousand glyphs": font("Many", [space, ...many.map((c) => letter(c)), ...first200.flatMap((c) => [letter(c, 1), letter(c, 2)])], {
      alternates: Object.fromEntries(first200.map((c) => [nameOf(c), [1, 2].map((n) => `${nameOf(c)}.alt${n}`)])),
      kerning: many.slice(0, 150).flatMap((l, i) => many.slice(0, 150).map((r, k) => ({ left: nameOf(l), right: nameOf(r), by: ((i * 7 + k * 13) % 120) - 100 }))),
    }),
    "a very long name": font("The Extraordinarily Long Handwriting Of Somebody With Many Names 🙂", abc),
    "a name without Latin letters": font("मेरी लिखावट", abc, { author: "परीक्षा" }),
    "a light one": font("Señor Ångström’s Handwriting Font", abc, { style: "Light", weight: 300 }),
    "no ink at all": font("Blank", [space, { ...letter("a"), outline: [] }, { ...letter("b"), outline: [[]] }]),
    "specks": font("Specks", [space, { ...letter("a"), outline: [...blob(30, 0, 360, 460), tiny(400), tiny(410)] }, { ...letter("b"), outline: [tiny(5)] }]),
    "huge kerning": font("Tight", abc, { kerning: [{ left: "a", right: "b", by: -99999 }, { left: "b", right: "c", by: 40000 }, { left: "c", right: "d", by: -700 }, { left: "x", right: "missing", by: -5 }, { left: "d", right: "e", by: 0.2 }] }),
    "far out": font("Far", [space, letter("a"), { ...letter("b"), advance: 9000, outline: blob(-3000, -2500, 11000, 6000) }]),
    "same letter twice": font("Twice", [space, letter("a"), { ...letter("a"), name: "a.again" }, { ...letter("b"), codes: [98, 0xd800, 0x110000, -4, 0xffff] }]),
  };
}
