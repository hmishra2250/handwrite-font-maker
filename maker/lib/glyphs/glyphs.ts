import type { Letter, Vec } from "../types";
import { ACCENTED, accented } from "./accents";
import type { Chosen } from "./choose";
import { RECIPES } from "./extras";
import { grow } from "./grow";
import { kitOf } from "./kit";
import { markOf } from "./marks";
import { short } from "./memo";
import { glyphName, MARK_NAMES } from "./names";
import { neaten, neatenAbove } from "./neat";
import { beside, boxOf, place, put, shapeOf, split, type Shape } from "./shape";

export type Glyph = {
  name: string;
  ch: string;
  codes: number[];
  /** Ink with the left end of the letter at x = 0. Marks of an accented letter may stick out to the left. */
  shape: Shape;
  /** The person's own fine tuning of the room around it. */
  tweak?: Letter["tweak"];
  /** How many writings of this character take turns. 0 if the person did not write it. */
  turns: number;
  /** The name of the glyph this one is spaced like: é like e. */
  like?: string;
};
/** An accent on its own, for text that stores letters and accents apart. `at` is the point that goes on the letter's seat. */
type Loose = { name: string; code: number; shape: Shape; side: "top" | "bottom"; at: Vec };

/** Characters that look the same as another one in handwriting and share its glyph. */
const SAME: Record<string, string> = { "'": "’ʼ′", "\"": "”″", ",": "‚", "-": "\u00ad‐‑", "‘": "ʻ", "·": "∙", "µ": "μ", "Đ": "Ð", "/": "∕" };
const alike = (ch: string) => [ch, ...(SAME[ch] ?? "")];

/** Stroke width for a pen this wide at some weight: -1 thinnest, 0 as written, 1 thickest. */
const nib = (pen: number, weight: number) => (weight < 0 ? pen * (1 + weight * 0.5) : pen + weight * (38 + pen * 0.2));

/**
 * Every glyph of the font standing on the line, not yet leaned or spaced: the person's letters, then what is made from
 * them. With `wanted`, only those characters are made; the person's own letters are always there, as they decide the spacing.
 */
export function makeGlyphs({ writings, lines, pen, penOf }: Chosen, neat: number, weight: number, wanted: Set<string> | null): { glyphs: Glyph[]; loose: Loose[] } {
  const glyphs: Glyph[] = [], mine = new Map<string, Shape>(), taken = new Set<string>();
  const add = (ch: string, shape: Shape, more: Partial<Glyph> = {}) => {
    const free = alike(ch).filter((c) => !taken.has(c));
    free.forEach((c) => taken.add(c));
    glyphs.push({ name: glyphName(ch), ch, codes: free.map((c) => c.codePointAt(0)!), shape, turns: 0, ...more });
  };
  // Someone who wrote both ' and ’ keeps both.
  for (const ch of writings.keys()) taken.add(ch);
  for (const [ch, all] of writings) all.forEach((w, i) => {
    const { scale, dy } = neaten(w, lines, neat), isMark = !/[\p{L}\p{N}]/u.test(ch), own = isMark ? pen : w.pen, { tweak } = w.letter;
    // Another pen on another page goes all the way; how a letter differs from the others of its own page is up to the neatness.
    const by = Math.round(nib(pen + (isMark ? 0 : own - penOf(w)) * (1 - neat), weight) / scale - own) / 2, ink = grow(w.ink, by, w.key);
    // A heavier pen reaches out on every side; the letter is squeezed a little so that it keeps its height.
    const squeeze = isMark || w.body.h < pen * 3 ? 1 : w.body.h / (w.body.h + 2 * by), foot = w.body.y * scale + dy;
    let raw = put(shapeOf(ink, short(`${w.key} ${by}`)), { sx: scale, sy: scale * squeeze, dy: squeeze === 1 ? dy : foot - (w.body.y - by) * scale * squeeze });
    if (w.above && neat > 0) {
      const { body, above } = split(raw), { size, gap, aside } = neatenAbove(w, lines, neat), { x, y, w: wide, h } = boxOf(body);
      if (above.ink.length) raw = beside(body, place(put(above, { sx: size / scale }), { x: x + wide / 2 + aside, y: y + h + gap }));
    }
    const shape = place(tweak ? put(raw, { sx: tweak.scale ?? 1, dy: tweak.dy ?? 0 }) : raw, { x: 0, atX: 0 });
    if (i) return void glyphs.push({ name: `${glyphName(ch)}.alt${i}`, ch, codes: [], shape, tweak, turns: all.length });
    mine.set(ch, shape);
    taken.delete(ch);
    add(ch, shape, { tweak, turns: all.length });
  });

  const kit = kitOf(mine, lines, nib(pen, weight)), missing = (ch: string) => !taken.has(ch) && (!wanted || alike(ch).some((c) => wanted.has(c)));
  for (const [ch, recipe] of Object.entries(RECIPES)) {
    // Accented i and j are spaced like the ones without a dot.
    const shape = (missing(ch) || (!taken.has(ch) && "ıȷ".includes(ch))) && recipe(kit);
    if (shape) add(ch, place(shape, { x: 0, atX: 0 }));
  }
  for (const ch of ACCENTED) {
    const made = missing(ch) && accented(ch, kit);
    if (made) add(ch, made.shape, { like: made.like && glyphName(made.like) });
  }
  const loose = Object.keys(MARK_NAMES).flatMap((key): Loose[] => {
    const code = Number(key), ch = String.fromCodePoint(code), mark = missing(ch) && markOf(ch, kit);
    if (!mark) return [];
    // Programs that cannot place accents show it over the middle of the letter before it, at the height of small letters.
    const { w } = boxOf(mark.shape), x = Math.round(-Math.max(w / 2 + 10, lines.x * 0.45)), y = Math.round(mark.side === "top" ? lines.x + lines.float : mark.joined ? 0 : -pen * 0.5 - lines.x * 0.055);
    return [{ name: glyphName(ch), code, shape: put(mark.shape, { dx: x, dy: y }), side: mark.side, at: [x, mark.joined ? -pen * 0.5 - lines.x * 0.055 : y] }];
  });
  return { glyphs, loose };
}
