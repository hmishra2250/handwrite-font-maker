import { clamp, median } from "../pen/geom";
import { LINES, type Cubic, type FontSpec, type GlyphSpec, type Ink, type Project, type Vec } from "../types";
import { seats } from "./accents";
import { choose } from "./choose";
import { sidesOf } from "./gap";
import { makeGlyphs } from "./glyphs";
import { habitOf } from "./habit";
import { memo } from "./memo";
import { glyphName } from "./names";
import type { Lines } from "./neat";
import { leaned } from "./shape";
import { space, type Piece, type Spacing } from "./space";

/** Spaces by code and width as a share of the usual space. */
const SPACES: [codes: number[], width: number][] = [[[0x2002], 2], [[0x2003], 4], [[0x2009, 0x202f], 0.5], [[0x200a], 0.25]];
const STYLES = { Light: -0.62, Regular: 0, Bold: 0.62 } as const, WEIGHTS = { Light: 300, Regular: 400, Bold: 700 } as const;
/** White between two straight stems when the person has not shown us their own, for small letters 440 high. */
const EVEN = 72;
/** The box that stands for a character the font does not have. */
const EMPTY = [[[60, 0], [420, 0], [420, 700], [60, 700]], [[100, 40], [100, 660], [380, 660], [380, 40]]].map((ring) => ring.map(([x, y], i): Cubic => { const a: Vec = [x, y], b = ring[(i + 1) % 4] as Vec; return [a, a, b, b]; }));

/** Each step of the work is remembered, so that a slider redoes only the steps after it. */
const sets = memo<ReturnType<typeof makeGlyphs>>(4), spacings = memo<Spacing>(6);

/**
 * Turns a person's letters into a finished font design. Pure: the same project always gives the same font.
 *
 * `only` lists the characters to make, for a quick look while a slider moves: these come out as in the full font,
 * which takes several times longer because of its hundreds of accented letters and signs.
 */
export function buildSpec(project: Project, style: FontSpec["style"] = "Regular", only?: string): FontSpec {
  const { settings } = project, chosen = choose(project), { writings, lines, pen } = chosen, wanted = only === undefined ? null : new Set(only);
  const lean = Math.tan((settings.slant * Math.PI) / 180), weight = clamp(settings.weight + STYLES[style], -1.5, 1.4), key = `${chosen.key} ${settings.neat} ${weight} ${wanted && [...wanted].sort().join("")}`;
  const { glyphs, loose } = sets(key, () => makeGlyphs(chosen, settings.neat, weight, wanted)), at = new Map(glyphs.map((g, i) => [g.name, i]));

  // Leaning moves the ends of a letter, so it is set back to x = 0. An accented letter goes with its plain one.
  const plain = glyphs.map((g, i) => (g.like ? at.get(g.like)! : i)), ends = glyphs.map((g) => reach(g.shape.ink, lean)), start = plain.map((p) => ends[p][0]), w = plain.map((p) => ends[p][1] - ends[p][0]);
  const even = EVEN * (lines.x / LINES.xHeight), habit = habitOf([...writings.values()].flat(), lines, even, project.rhythm);
  const spacing = spacings(`${key} ${lean} ${habit.key}`, () => {
    const pieces = glyphs.map((g, i): Piece => ({ name: g.name, ch: g.ch, turns: g.turns, sides: sidesOf(g.shape.ink, lean, start[i], w[i]), like: g.like ? plain[i] : undefined }));
    return space(pieces, lines, pen, even, habit);
  });

  const shown = new Set<string>(), alternates: FontSpec["alternates"] = {}, placed = glyphs.flatMap((g, i): GlyphSpec[] => {
    const [first, turn] = g.name.split(".");
    if (wanted && (turn ? !shown.has(first) : !g.codes.some((c) => wanted.has(String.fromCodePoint(c))))) return [];
    shown.add(g.name);
    if (turn) (alternates[first] ??= []).push(g.name);
    const { before = 0, after = 0, dx = 0 } = glyphs[plain[i]].tweak ?? {}, lsb = Math.round(spacing.before[i] + before), rsb = Math.round(spacing.after[i] + after + settings.spacing), move = lsb + dx - start[i];
    return [{ name: g.name, codes: g.codes, outline: leaned(g.shape.curves(), lean, move), advance: Math.max(0, Math.round(w[i]) + lsb + rsb), anchor: /[\p{Ll}\p{Lu}]/u.test(g.ch) ? anchorsOf(seats(g.shape, lines, pen, g.ch), lean, move) : undefined }];
  });
  const marks = loose.map(({ name, code, shape, side, at }): GlyphSpec => ({ name, codes: [code], outline: leaned(shape.curves(), lean), advance: 0, anchor: anchorsOf({ [side]: at }, lean) }));
  const own = (side: number[]) => median(side.filter((_, i) => glyphs[i].turns)), word = Math.max(80, Math.round(spacing.word * settings.wordSpace - own(spacing.before) - own(spacing.after)));
  return {
    family: project.name, style, weight: WEIGHTS[style], author: project.author, ...heights(lines, settings.neat),
    glyphs: [
      { name: ".notdef", codes: [], outline: EMPTY, advance: 480 }, { name: "space", codes: [32, 0xa0], outline: [], advance: word },
      ...SPACES.map(([codes, width]): GlyphSpec => ({ name: glyphName(String.fromCodePoint(codes[0])), codes, outline: [], advance: Math.round(word * width) })), ...placed, ...marks,
    ],
    alternates, kerning: wanted ? spacing.kerning.filter((k) => shown.has(k.left) && shown.has(k.right)) : spacing.kerning, ligatures: [],
  };
}

/**
 * Line height, with room for tall letters, for an accent on a capital and for tails, but within what programs and readers
 * are used to. It does not depend on the weight, so that a bold word does not push the lines apart.
 */
function heights(lines: Lines, neat: number): Pick<FontSpec, "ascender" | "descender" | "xHeight" | "capHeight"> {
  const base = lines.base * Math.min(1, neat * 2);
  return {
    ascender: Math.round(clamp(Math.max(lines.tall, lines.cap + lines.x * 0.5) + 20, 880, 1080)), descender: Math.round(clamp(lines.tail - 65, -560, -260)),
    xHeight: Math.round(lines.x - base), capHeight: Math.round(lines.cap - base),
  };
}

const anchorsOf = (points: { top?: Vec; bottom?: Vec }, lean: number, dx = 0): GlyphSpec["anchor"] =>
  Object.fromEntries(Object.entries(points).map(([side, [x, y]]) => [side, [Math.round(x + y * lean + dx), Math.round(y)]]));

/** The left and the right end of some ink once it is leaned over. */
function reach(ink: Ink, lean: number): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const ring of ink) for (const [x, y] of ring) { const at = x + y * lean; if (at < lo) lo = at; if (at > hi) hi = at; }
  return [lo, hi];
}
