import type { FontFormat, FontSpec, GlyphSpec, Outline } from "../types";
import { cff, drawCubic } from "./cff";
import { drawTrueType, glyf, type Box, type Drawn } from "./glyf";
import { kerning, layout, isMark } from "./layout";
import { fontNames } from "./names";
import { assemble, characters, cmap, GASP, head, hhea, hmtx, kern, maxp, name, os2, post, PREP, type Metric } from "./tables";
import { woff, woff2 } from "./woff";

/** A font has room for numbers up to 32,767. One character beyond that would spoil the whole file, so it is left out. */
const fits = ({ outline, advance }: GlyphSpec) => Math.abs(advance) < 16000 && outline.every((c) => c.every((q) => q.every(([x, y]) => Math.abs(x) < 16000 && Math.abs(y) < 16000)));

/** Writes a font file that installs and works everywhere. */
export async function compileFont(wanted: FontSpec, format: FontFormat): Promise<Uint8Array<ArrayBuffer>> {
  // Half a character or a number beyond the last one cannot be typed, and programs refuse a font that claims to have it.
  const isCharacter = (c: number) => c > 0 && c < 0x110000 && c !== 0xffff && (c < 0xd800 || c > 0xdfff);
  const spec = { ...wanted, glyphs: wanted.glyphs.map((g) => (fits(g) ? { ...g, codes: g.codes.filter(isCharacter) } : { name: g.name, codes: [], outline: [], advance: 0 })) };
  if (format === "otf") return cubicFont(spec);
  const { file, shapes, metrics } = quadraticFont(spec, format !== "ttf");
  return format === "ttf" ? file : format === "woff" ? woff(file) : woff2(file, shapes, metrics);
}

/** Shapes that were drawn before are kept, as the page builds the font again and again while a slider moves. */
function remember<T>(draw: (outline: Outline) => T): (outline: Outline) => T {
  const drawn = new WeakMap<Outline, T>();
  return (outline) => {
    const shape = drawn.get(outline) ?? draw(outline);
    drawn.set(outline, shape);
    return shape;
  };
}
const cubic = remember(drawCubic), quadratic = remember(drawTrueType);

/** OpenType with cubic curves: the smoothest shapes and a small file. Best on a Mac and in design programs. */
function cubicFont(spec: FontSpec): Uint8Array<ArrayBuffer> {
  const shapes = spec.glyphs.map((g) => cubic(g.outline)), metrics = measure(spec, shapes.map((s) => s.box)), names = fontNames(spec);
  const glyphs = spec.glyphs.map((g, i) => ({ name: g.name, advance: metrics[i].advance, shape: shapes[i] }));
  return assemble({ ...common(spec, metrics, false), maxp: maxp([], glyphs.length), post: post(null), "CFF ": cff(glyphs, { postScript: names.postScript, box: around(metrics) }) }, true);
}

/** TrueType, with quadratic curves: works everywhere. Web fonts leave out what only older desktop programs read. */
function quadraticFont(spec: FontSpec, web: boolean): { file: Uint8Array<ArrayBuffer>; shapes: Drawn[]; metrics: Metric[] } {
  const shapes = spec.glyphs.map((g) => quadratic(g.outline)), metrics = measure(spec, shapes.map((s) => s.box)), { glyf: drawing, loca, long } = glyf(shapes);
  const tables: Record<string, Uint8Array> = { ...common(spec, metrics, long), maxp: maxp(shapes, shapes.length), post: post(web ? null : spec.glyphs.map((g) => g.name)), glyf: drawing, loca, gasp: GASP, prep: PREP };
  if (!web) {
    const typed = new Map(spec.glyphs.flatMap((g, i) => (g.codes.length ? [[g.name, i]] : []))), pairs = kerning(spec, (n) => typed.get(n) ?? -1);
    if (pairs.size) tables.kern = kern(pairs);
  }
  return { file: assemble(tables, false), shapes, metrics };
}

/** An accent takes no room of its own: it sits on the letter before it. */
const measure = (spec: FontSpec, boxes: Box[]): Metric[] => spec.glyphs.map((g, i) => ({ advance: isMark(g.codes) ? 0 : Math.max(0, Math.round(g.advance)), box: boxes[i] }));
/** The box around all glyphs. */
function around(metrics: Metric[]): Box {
  const boxes = metrics.map((m) => m.box).filter((b) => b[2] > b[0]), side = (k: number, pick: (...v: number[]) => number) => (boxes.length ? pick(...boxes.map((b) => b[k])) : 0);
  return [side(0, Math.min), side(1, Math.min), side(2, Math.max), side(3, Math.max)];
}

/** The tables that both kinds of font share. */
function common(spec: FontSpec, metrics: Metric[], longPlaces: boolean): Record<string, Uint8Array> {
  // The version goes up every day, so that an improved font wins over an older one that is already installed.
  const SINCE_1904 = 2082844800, now = Date.now() / 1000, days = Math.max(0, Math.floor((now - Date.UTC(2026, 0, 1) / 1000) / 86400)), version = 1 + days / 1000;
  const map = characters(spec), box = around(metrics), rules = layout(spec);
  return {
    ...rules.tables,
    head: head(spec, version, now + SINCE_1904, box, longPlaces),
    hhea: hhea(spec, metrics),
    hmtx: hmtx(metrics),
    cmap: cmap(map),
    "OS/2": os2(spec, metrics, map.map(([c]) => c), box, rules.reach),
    name: name(fontNames(spec), `Version ${version.toFixed(3)}`, spec.author, rules.names),
  };
}
