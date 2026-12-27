import { brotli } from "./brotli";
import { ascii, Bytes } from "./bytes";
import type { Drawn } from "./glyf";
import type { Metric } from "./tables";

/** Packs bytes with the browser's own packer. Where it has none, or where that does not help, they stay as they are. */
export async function squeeze(bytes: Uint8Array, method: "deflate" | "deflate-raw"): Promise<Uint8Array> {
  if (typeof CompressionStream === "undefined") return bytes;
  try {
    const packed = new Uint8Array(await new Response(new Blob([bytes as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream(method))).arrayBuffer());
    return packed.length < bytes.length ? packed : bytes;
  } catch {
    return bytes;
  }
}

type Entry = { tag: string; sum: number; bytes: Uint8Array };
/** The tables of a finished font file. */
function entries(file: Uint8Array<ArrayBuffer>): Entry[] {
  const view = new DataView(file.buffer);
  return Array.from({ length: view.getUint16(4) }, (_, i) => {
    const at = 12 + 16 * i, start = view.getUint32(at + 8);
    return { tag: String.fromCharCode(...file.subarray(at, at + 4)), sum: view.getUint32(at + 4), bytes: file.subarray(start, start + view.getUint32(at + 12)) };
  });
}
const flavour = (file: Uint8Array) => file.subarray(0, 4);

/** WOFF: every table packed by itself. */
export async function woff(file: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const tables = entries(file), directory = new Bytes(), data = new Bytes(), start = 44 + 20 * tables.length;
  for (const { tag, sum, bytes } of tables) {
    const body = await squeeze(bytes, "deflate");
    directory.add(ascii(tag)).u32(start + data.length, body.length, bytes.length, sum);
    data.add(body).pad(4);
  }
  return new Bytes().add(ascii("wOFF")).add(flavour(file)).u32(start + data.length).u16(tables.length, 0).u32(file.length).u16(1, 0).u32(0, 0, 0, 0, 0).add(directory.done()).add(data.done()).done();
}

/** Tables that WOFF2 knows by number. */
const KNOWN = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca", "prep", "CFF ", "VORG", "EBDT", "EBLC", "gasp", "hdmx", "kern", "LTSH", "PCLT", "VDMX", "vhea", "vmtx", "BASE", "GDEF", "GPOS", "GSUB"];

/** WOFF2: shapes sorted into streams of like with like, and then everything packed together. About a seventh smaller than WOFF. */
export function woff2(file: Uint8Array<ArrayBuffer>, shapes: Drawn[], metrics: Metric[]): Uint8Array<ArrayBuffer> {
  const directory = new Bytes(), data = new Bytes(), cuts: number[] = [], tables = entries(file), LONG_PLACES = 51;
  // Where each shape starts and its left edge follow from the shapes, so of those two tables only the widths are kept.
  const shorter: Record<string, { version: number; parts: Uint8Array[] }> = shapes.some((s) => s.ends.length) ? {
    glyf: { version: 0, parts: streams(shapes, tables.find((t) => t.tag === "head")!.bytes[LONG_PLACES]) },
    loca: { version: 0, parts: [] },
    hmtx: { version: 1, parts: [new Bytes().u8(3).u16(...metrics.map((m) => m.advance)).done()] },
  } : {};
  for (const { tag, bytes } of tables) {
    const short = shorter[tag], AS_IT_IS = tag === "glyf" || tag === "loca" ? 3 : 0, parts = short?.parts ?? [bytes.slice()];
    if (tag === "head") {
      const REPACKED = 8;
      parts[0][16] |= REPACKED;
    }
    directory.u8(KNOWN.indexOf(tag) | ((short?.version ?? AS_IT_IS) << 6));
    base128(directory, bytes.length);
    if (short) base128(directory, parts.reduce((n, p) => n + p.length, 0));
    for (const part of parts) {
      data.add(part);
      if (tag === "glyf") cuts.push(data.length);
    }
  }
  const packed = brotli(data.done(), cuts), length = 48 + directory.length + packed.length;
  return new Bytes().add(ascii("wOF2")).add(flavour(file)).u32((length + 3) & ~3).u16(tables.length, 0).u32(file.length, packed.length).u16(1, 0).u32(0, 0, 0, 0, 0).add(directory.done()).add(packed).pad(4).done();
}

/** Whole numbers in as few bytes as they need, seven bits in each. */
function base128(out: Bytes, value: number): void {
  for (let shift = 28; shift >= 0; shift -= 7) if (value >>> shift || !shift) out.u8(((value >>> shift) & 127) | (shift ? 128 : 0));
}

/** The shapes as WOFF2 wants them, in three parts: how many contours and points, which way every step goes, and how far. */
function streams(shapes: Drawn[], longPlaces: number): Uint8Array[] {
  const contours = new Bytes(), points = new Bytes(), ways = new Bytes(), steps = new Bytes();
  const count = (out: Bytes, n: number) => (n < 253 ? out.u8(n) : n < 506 ? out.u8(255, n - 253) : n < 762 ? out.u8(254, n - 506) : out.u8(253).u16(n));
  for (const { ends, x, y, on } of shapes) {
    contours.u16(ends.length);
    ends.forEach((end, i) => count(points, end - (i ? ends[i - 1] : -1)));
    let px = 0, py = 0;
    x.forEach((_, i) => {
      const dx = x[i] - px, dy = y[i] - py, w = Math.abs(dx), h = Math.abs(dy), off = on[i] ? 0 : 128, signs = (dx < 0 ? 0 : 1) + (dy < 0 ? 0 : 2);
      [px, py] = [x[i], y[i]];
      if (!dx && h < 1280) {
        ways.u8(off + ((h & 0xf00) >> 7) + (dy < 0 ? 0 : 1));
        steps.u8(h);
      } else if (!dy && w < 1280) {
        ways.u8(off + 10 + ((w & 0xf00) >> 7) + (dx < 0 ? 0 : 1));
        steps.u8(w);
      } else if (w < 65 && h < 65) {
        ways.u8(off + 20 + ((w - 1) & 0x30) + (((h - 1) & 0x30) >> 2) + signs);
        steps.u8((((w - 1) & 15) << 4) | ((h - 1) & 15));
      } else if (w < 769 && h < 769) {
        ways.u8(off + 84 + 12 * ((w - 1) >> 8) + (((h - 1) >> 8) << 2) + signs);
        steps.u8(w - 1, h - 1);
      } else if (w < 4096 && h < 4096) {
        ways.u8(off + 120 + signs);
        steps.u8(w >> 4, ((w & 15) << 4) | (h >> 8), h);
      } else {
        ways.u8(off + 124 + signs);
        steps.u16(w, h);
      }
    });
    if (ends.length) count(steps, 0); // no hinting instructions
  }
  // Boxes are left out, as they follow from the points: a table of zero bits says so.
  const boxes = 4 * ((shapes.length + 31) >> 5), sizes = [contours, points, ways, steps].map((b) => b.length);
  return [
    new Bytes().u16(0, 0, shapes.length, longPlaces).u32(...sizes, 0, boxes, 0).add(contours.done()).add(points.done()).done(),
    ways.done(),
    steps.add(new Uint8Array(boxes)).done(),
  ];
}
