import { UPM, type FontSpec } from "../types";
import { ascii, Bytes, tag } from "./bytes";
import type { Box, Drawn } from "./glyf";
import type { FontNames } from "./names";
import { codePages, unicodeRanges } from "./scripts";

/** Which glyph shows each character, sorted by character. The first glyph to claim one keeps it. */
export function characters(spec: FontSpec): [code: number, glyph: number][] {
  const map = new Map<number, number>();
  spec.glyphs.forEach((g, i) => g.codes.forEach((c) => map.has(c) || map.set(c, i)));
  return [...map].sort((a, b) => a[0] - b[0]);
}

/** Runs of characters that follow each other and show glyphs that follow each other. */
function runs(map: [number, number][]): [from: number, to: number, glyph: number][] {
  const out: [number, number, number][] = [];
  for (const [code, glyph] of map) {
    const last = out.at(-1);
    if (last && code === last[1] + 1 && glyph === last[2] + code - last[0]) last[1] = code;
    else out.push([code, code, glyph]);
  }
  return out;
}

/** The character map twice over: format 4, which every program reads, and format 12, which also holds emoji. */
export function cmap(map: [number, number][]): Uint8Array {
  const short = [...runs(map.filter(([c]) => c < 0xffff)), [0xffff, 0xffff, 0]], long = runs(map), n = short.length;
  const power = 2 ** Math.floor(Math.log2(n)), four = new Bytes().u16(4, 16 + 8 * n, 0, 2 * n, 2 * power, Math.log2(power), 2 * n - 2 * power);
  four.u16(...short.map(([, to]) => to), 0, ...short.map(([from]) => from), ...short.map(([from, , glyph]) => (from === 0xffff ? 1 : glyph - from)), ...short.map(() => 0));
  const twelve = new Bytes().u16(12, 0).u32(16 + 12 * long.length, 0, long.length);
  long.forEach((run) => twelve.u32(...run));
  const first = 4 + 4 * 8, second = first + four.length;
  // Platform 0 is Unicode, 3 is Windows. Both point to the same two maps.
  return new Bytes().u16(0, 4).u16(0, 3).u32(first).u16(0, 4).u32(second).u16(3, 1).u32(first).u16(3, 10).u32(second).add(four.done()).add(twelve.done()).done();
}

export function name(names: FontNames, version: string, author: string | undefined, more: [number, string][]): Uint8Array {
  const records = ([[1, names.family], [2, names.style], [3, `${version};${names.postScript}`], [4, names.full], [5, version], [6, names.postScript], [9, author?.trim() ?? ""], [13, "Made from a person’s own handwriting. The font belongs to that person, who may use it for anything."], [16, names.group?.family ?? ""], [17, names.group?.style ?? ""], ...more] as [number, string][]).filter(([, text]) => text);
  const out = new Bytes().u16(0, records.length, 6 + 12 * records.length), texts = new Bytes();
  for (const [id, text] of records) {
    // Windows, Unicode, English. Programs show this one whatever language they run in.
    out.u16(3, 1, 0x409, id, 2 * text.length, texts.length);
    for (let i = 0; i < text.length; i++) texts.u16(text.charCodeAt(i));
  }
  return out.add(texts.done()).done();
}

export const head = (spec: FontSpec, version: number, seconds: number, box: Box, longPlaces: boolean) =>
  new Bytes().u16(1, 0).u32(Math.round(version * 65536), 0, 0x5f0f3cf5).u16(3, UPM).u32(Math.floor(seconds / 2 ** 32), seconds, Math.floor(seconds / 2 ** 32), seconds)
    .u16(...box, spec.style === "Bold" ? 1 : 0, 7, 2, longPlaces ? 1 : 0, 0).done();

export type Metric = { advance: number; box: Box };
export function hhea(spec: FontSpec, glyphs: Metric[]): Uint8Array {
  const drawn = glyphs.filter((g) => g.box[2] > g.box[0]), least = (v: number[]) => (v.length ? Math.min(...v) : 0);
  const right = drawn.map((g) => g.advance - g.box[2]), widest = drawn.length ? Math.max(...drawn.map((g) => g.box[2])) : 0;
  return new Bytes().u16(1, 0, spec.ascender, spec.descender, 0, Math.max(...glyphs.map((g) => g.advance)), least(drawn.map((g) => g.box[0])), least(right), widest, 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length).done();
}
export const hmtx = (glyphs: Metric[]) => new Bytes().u16(...glyphs.flatMap((g) => [g.advance, g.box[0]])).done();

export function os2(spec: FontSpec, glyphs: Metric[], codes: number[], box: Box, reach: number): Uint8Array {
  const wide = glyphs.filter((g) => g.advance > 0), bold = spec.style === "Bold", LAST = 0xffff;
  const INSTALLABLE = 0, SCRIPT_CLASS = 10 << 8, HANDWRITTEN = 3, USE_TYPO_METRICS = 1 << 7;
  return new Bytes()
    .u16(4, wide.length ? wide.reduce((n, g) => n + g.advance, 0) / wide.length : 0, spec.weight, 5, INSTALLABLE)
    // Size and place of lowered and raised text, then of the line through struck-out text.
    .u16(650, 600, 0, 75, 650, 600, 0, 350, 50, spec.xHeight * 0.6, SCRIPT_CLASS).u8(HANDWRITTEN, 0, 0, 0, 0, 0, 0, 0, 0, 0)
    .u32(...unicodeRanges(codes)).add(ascii("NONE")).u16((bold ? 1 << 5 : 1 << 6) | USE_TYPO_METRICS, Math.min(codes[0] ?? LAST, LAST), Math.min(codes.at(-1) ?? LAST, LAST))
    // Line height, the same everywhere. Windows also clips to the last two, so they must hold every glyph.
    .u16(spec.ascender, spec.descender, 0, Math.max(spec.ascender, box[3], spec.reach?.[0] ?? 0), Math.max(-spec.descender, -box[1], -(spec.reach?.[1] ?? 0)))
    .u32(...codePages(codes)).u16(spec.xHeight, spec.capHeight, 0, 32, reach).done();
}

/** Glyph names, for PDF readers. TrueType keeps them here; the other format has its own place for them. */
export function post(names: string[] | null): Uint8Array {
  const out = new Bytes().u32(names ? 0x20000 : 0x30000, 0).u16(-100, 50).u32(0, 0, 0, 0, 0);
  if (!names) return out.done();
  const BUILT_IN = 258;
  out.u16(names.length, ...names.map((_, i) => (i ? BUILT_IN + i - 1 : 0)));
  for (const n of names.slice(1)) out.u8(n.length).add(ascii(n));
  return out.done();
}

/** The old kerning table, for programs that know no other. It has room for 10,920 pairs: the strongest are kept. */
export function kern(pairs: Map<number, Map<number, number>>): Uint8Array {
  const list = [...pairs].flatMap(([left, row]) => [...row].map(([right, by]) => [left, right, by])).sort((a, b) => Math.abs(b[2]) - Math.abs(a[2])).slice(0, 10920).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const n = list.length, power = 2 ** Math.floor(Math.log2(n));
  return new Bytes().u16(0, 1, 0, 14 + 6 * n, 1, n, 6 * power, Math.log2(power), 6 * n - 6 * power).u16(...list.flat()).done();
}

/** The sizes a program must make room for. Without TrueType shapes only the number of glyphs counts. */
export function maxp(shapes: Drawn[], count: number): Uint8Array {
  if (!shapes.length) return new Bytes().u16(0, 0x5000, count).done();
  const most = (of: (g: Drawn) => number) => Math.max(...shapes.map(of));
  return new Bytes().u16(1, 0, count, most((g) => g.x.length), most((g) => g.ends.length), 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0).done();
}

/** Our glyphs carry no hints for small sizes. These two ask for smooth edges at every size and no gaps in thin strokes. */
export const GASP = new Bytes().u16(1, 1, 0xffff, 15).done(), PREP = new Uint8Array([0xb8, 0x01, 0xff, 0x85, 0xb0, 0x04, 0x8d]);

const sum = (bytes: Uint8Array) => {
  let n = 0;
  for (let i = 0; i < bytes.length; i += 4) n = (n + ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3])) >>> 0;
  return n;
};
/** Puts the tables into one file, with their checksums. */
export function assemble(tables: Record<string, Uint8Array>, cubic: boolean): Uint8Array<ArrayBuffer> {
  const tags = Object.keys(tables).sort((a, b) => (a < b ? -1 : 1)), n = tags.length, power = 2 ** Math.floor(Math.log2(n));
  const out = new Bytes().u16(...(cubic ? tag("OTTO") : [1, 0]), n, 16 * power, Math.log2(power), 16 * n - 16 * power);
  let at = 12 + 16 * n;
  for (const t of tags) {
    out.add(ascii(t)).u32(sum(new Bytes().add(tables[t]).pad(4).done()), at, tables[t].length);
    at += (tables[t].length + 3) & ~3;
  }
  tags.forEach((t) => out.add(tables[t]).pad(4));
  const file = out.done(), view = new DataView(file.buffer), headAt = 12 + 16 * tags.indexOf("head");
  view.setUint32(view.getUint32(headAt + 8) + 8, 0xb1b0afba - sum(file));
  return file;
}
