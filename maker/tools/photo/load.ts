import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { deserialize, serialize } from "node:v8";
import { COPY_LINES } from "@/lib/lines";
import { lookWith, readText, type Guesses, type Look } from "@/lib/photo/align";
import { attempt } from "@/lib/photo/attempt";
import { firstLook, makeFrame } from "@/lib/photo/frame";
import type { Pieces } from "@/lib/photo/pieces";
import type { Map8, MapF, Mat } from "@/lib/photo/raster";
import { makeReader, READERS, together, type Reader } from "@/lib/photo/reader";
import type { Box } from "@/lib/types";

const PIL = `import sys
from PIL import Image, ImageOps
im = ImageOps.exif_transpose(Image.open(sys.argv[1])).convert("RGBA")
im.thumbnail((int(sys.argv[2]),) * 2, Image.LANCZOS)
sys.stdout.buffer.write(im.width.to_bytes(4, "little") + im.height.to_bytes(4, "little") + im.tobytes())`;
/** A photo as the browser would hand it over: upright, 4 bytes a pixel, long side at most `max`. */
export async function loadPhoto(file: string, max = 4096): Promise<{ data: Uint8Array; w: number; h: number }> {
  // On a machine without sharp, PYTHON names a Python that has PIL.
  if (process.env.PYTHON) {
    const out = spawnSync(process.env.PYTHON, ["-I", "-c", PIL, file, String(max)], { maxBuffer: 2 ** 30 }).stdout, w = out.readUInt32LE(0), h = out.readUInt32LE(4);
    return { data: new Uint8Array(out.buffer, out.byteOffset + 8, w * h * 4), w, h };
  }
  const { default: sharp } = await import("sharp"), { data, info } = await sharp(file).rotate().resize(max, max, { fit: "inside", withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), w: info.width, h: info.height };
}
/** A letter reader from a file, or several that give their opinions together: "a.bin+b.bin". */
export const openReader = (files: string): Reader => together(files.split("+").map((f) => {
  const b = readFileSync(f);
  return makeReader(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
}));
/** The readers of the app, for `openReader`. */
export const OURS = READERS.map((f) => `public/${f}`).join("+");

export type Truth = {
  size: [number, number]; paper: string; pen: string; desk: string; xh: number; xhPixels: number; corners: [number, number][]; page: [number, number]; writer: string;
  letters: { id: number; ch: string; box: [number, number, number, number]; pen: number; strokes: [number, number][][] }[];
};
export const loadTruth = (photo: string): Truth => JSON.parse(readFileSync(photo.replace(/\.jpg$/, ".json"), "utf8"));
export const overlap = (a: Box, b: Box) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? (w * h) / (a.w * a.h + b.w * b.h - w * h) : 0;
};

/** The straightened page. */
export type Page = { on: Map8; ink: MapF; size: number; pen: number; full: number; toPhoto: Mat; photo?: { w: number; h: number } };
type Kept = { w: number; h: number; on: Uint8Array; ink: Uint16Array; size: number; pen: number; full: number; toPhoto: Mat; photo?: { w: number; h: number } };
const pack = (f: Page, photo?: { w: number; h: number }): Kept => ({ w: f.on.w, h: f.on.h, on: Uint8Array.from(f.on.d), ink: Uint16Array.from(f.ink.d, (v) => Math.min(65535, Math.round(v * 40000))), size: f.size, pen: f.pen, full: f.full, toPhoto: f.toPhoto, photo });
const unpack = (k: Kept): Page => ({ on: { w: k.w, h: k.h, d: k.on }, ink: { w: k.w, h: k.h, d: Float32Array.from(k.ink, (v) => v / 40000) }, size: k.size, pen: k.pen, full: k.full, toPhoto: k.toPhoto, photo: k.photo });
/** The page without reading it, at the size it seems to have at first. Kept in `cache/frames`; empty that folder after a change to frame.ts, ink.ts or paper.ts. */
export async function page(photo: string, cache: string): Promise<Page | null> {
  const at = `${cache}/frames/${photo.split("/").pop()}`;
  if (cache && existsSync(at)) return unpack(deserialize(readFileSync(at)));
  const { data, w, h } = await loadPhoto(photo), f = makeFrame(data, w, h);
  if (f && cache) mkdirSync(`${cache}/frames`, { recursive: true }), writeFileSync(at, serialize(pack(f)));
  return f;
}

/** Asks only once about each group, so that trying many settings on the same photo is quick. */
function remember(look: Look, answers: number): Look {
  const known = new Map<string, Float32Array>();
  return (groups) => {
    const fresh = groups.filter((ids) => !known.has(ids.join())), rows = fresh.length ? look(fresh) : new Float32Array(0), out = new Float32Array(groups.length * answers);
    fresh.forEach((ids, k) => known.set(ids.join(), rows.slice(k * answers, (k + 1) * answers)));
    groups.forEach((ids, k) => out.set(known.get(ids.join())!, k * answers));
    return out;
  };
}

/**
 * Everything up to the matching, as the app does it, kept in a folder so that a change to what follows can be judged in seconds.
 * Empty the folder after a change to anything before the matching. SIZES=rough or SIZES=other tries only one size.
 */
export type Prepared = { p: Pieces; g: Guesses; look: Look; pen: number; size: number; toPhoto: Mat; sheet: Page; fit: number; ms: number[] };
export async function prepare(photo: string, reader: Reader, readerName: string, cache: string, lines: readonly string[] = COPY_LINES): Promise<Prepared | null> {
  const at = `${cache}/${photo.split("/").slice(-2).join("-")}.${readerName}.read`, start = process.cpuUsage().user;
  type Kept1 = { p: Omit<Pieces, "middles"> & { middles: Float32Array[] }; g: Guesses; sheet: Kept; fit: number; ms: number[] };
  let kept: Kept1 | null = null;
  if (cache && existsSync(at)) kept = deserialize(readFileSync(at));
  else {
    const { data, w, h } = await loadPhoto(photo), r = attempt(data, w, h, firstLook(data, w, h), readText(lines), reader, undefined, process.env.SIZES as "rough" | "other" | undefined);
    if (r) {
      const { middles, ...p } = r.pieces;
      kept = { p: { ...p, middles: middles.map((l) => Float32Array.from({ length: p.w + 1 }, (_, x) => l(x))) }, g: r.seen, sheet: pack(r.frame, { w, h }), fit: r.fit, ms: [(process.cpuUsage().user - start) / 1000] };
    }
    if (cache) mkdirSync(cache, { recursive: true }), writeFileSync(at, serialize(kept));
  }
  if (!kept) return null;
  const { sheet: s, ...more } = kept, p: Pieces = { ...kept.p, middles: kept.p.middles.map((l) => (x: number) => l[Math.max(0, Math.min(l.length - 1, Math.round(x)))]) };
  return { ...more, p, pen: s.pen, size: s.size, toPhoto: s.toPhoto, sheet: unpack(s), look: remember(lookWith(p, reader, s.pen, s.size), reader.answers) };
}
