import { brotliDecompressSync, crc32, inflateRawSync } from "node:zlib";
import * as opentype from "opentype.js";
import { describe, expect, it, vi } from "vitest";
import { compileFamily, compileFont, iphoneProfile, level } from "@/lib/font";
import { brotli } from "@/lib/font/brotli";
import type { FontSpec } from "@/lib/types";
import { font, letter } from "@/tools/font/plain";

// Fonts say when they were made. With the clock stopped, the same design gives the same file every time.
vi.setSystemTime(new Date(2026, 11, 24));

const abc = (family: string, style: "Light" | "Regular" | "Bold" = "Regular") => font(family, [..." abcdefghijklmnopqrstuvwxyz"].map((c) => letter(c)), { style });
const noise = (n: number, kinds: number) => { let x = 99; return Uint8Array.from({ length: n }, () => ((x = Math.imul(x, 1664525) + 1013904223) >>> 24) % kinds); };

const plainFile = await compileFont(abc("Test"), "ttf");

describe("web fonts", () => {
  it.each([
    ["nothing", new Uint8Array()], ["one byte", Uint8Array.of(7)], ["noise", noise(5000, 256)], ["a few values", noise(20000, 5)], ["only zeros", new Uint8Array(300000)],
    ["words", new TextEncoder().encode("the quick brown fox and the lazy dog, ".repeat(200))], ["a font", plainFile],
  ])("our packing of %s is undone by a normal Brotli reader", (_, data) => {
    const packed = brotli(data, []);
    expect(Buffer.compare(brotliDecompressSync(packed), data)).toBe(0);
    expect(packed.length).toBeLessThan(data.length * 1.01 + 20);
  });

  it("WOFF2 lists its parts with the lengths they really have", async () => {
    const b = Buffer.from(await compileFont(abc("Test"), "woff2"));
    let at = 48, total = 0;
    const number = () => { let n = 0; do n = n * 128 + (b[at] & 127); while (b[at++] & 128); return n; };
    for (let left = b.readUInt16BE(12); left; left--) {
      const flags = b[at++], kind = flags & 63, version = flags >> 6, GLYF = 10, LOCA = 11, whole = number();
      total += (kind === GLYF || kind === LOCA ? version !== 3 : version) ? number() : whole;
    }
    expect(b.toString("latin1", 0, 4)).toBe("wOF2");
    expect(b.readUInt32BE(8)).toBe(b.length);
    expect(brotliDecompressSync(b.subarray(at, at + b.readUInt32BE(20)))).toHaveLength(total);
  });

  it("WOFF holds the same shapes as the font for computers", async () => {
    const web = opentype.parse((await compileFont(abc("Test"), "woff")).buffer), plain = opentype.parse(plainFile.buffer);
    for (const c of "agz") expect(web.charToGlyph(c).path.commands).toEqual(plain.charToGlyph(c).path.commands);
  });
});

/** Opens a zip as an unpacking program does, from the list at its end. */
function unzip(zip: Uint8Array): Map<string, Buffer> {
  const b = Buffer.from(zip), end = b.length - 22, files = new Map<string, Buffer>();
  let at = b.readUInt32LE(end + 16);
  for (let left = b.readUInt16LE(end + 10); left; left--) {
    const size = b.readUInt32LE(at + 20), length = b.readUInt16LE(at + 28), start = b.readUInt32LE(at + 42) + 30 + length, body = b.subarray(start, start + size), data = b.readUInt16LE(at + 10) ? inflateRawSync(body) : body;
    expect(crc32(data)).toBe(b.readUInt32LE(at + 16));
    // Made by Unix, names in UTF-8, readable files: without all three, some programs fail on "José".
    expect([b[at + 5], b.readUInt16LE(at + 8), (b.readUInt32LE(at + 38) >>> 16).toString(8)]).toEqual([3, 1 << 11, "100644"]);
    files.set(b.toString("utf8", at + 46, at + 46 + length), data);
    at += 46 + length;
  }
  return files;
}
const fontsIn = (profile: Uint8Array) => [...Buffer.from(profile).toString().matchAll(/<data>(.*?)<\/data>/g)].map((m) => Buffer.from(m[1], "base64"));
const idsIn = (profile: Uint8Array) => Buffer.from(profile).toString().match(/<key>Payload(UUID|Identifier)<\/key>\n<string>.*?<\/string>/g);

describe("downloads", () => {
  it("the family zip has every font, a profile for phones and help for each program people use", async () => {
    const specs = (["Light", "Regular", "Bold"] as const).map((s) => abc("José & Søn", s)), files = unzip(await compileFamily(specs, ["ttf", "otf"]));
    const name = (style: string) => `José & Søn ${style}`;
    expect([...files.keys()]).toEqual(["How to install.txt", ...["Light", "Regular", "Bold"].map((s) => `${name(s)}.ttf`), ...["Light", "Regular", "Bold"].map((s) => `For design programs/${name(s)}.otf`), "José & Søn for iPhone and iPad.mobileconfig"]);
    for (const s of ["Light", "Regular", "Bold"]) expect(files.get(`${name(s)}.ttf`)!.equals(await compileFont(abc("José & Søn", s as "Light"), "ttf"))).toBe(true);
    for (const program of ["WINDOWS", "MAC", "IPHONE AND IPAD", "WORD", "CANVA", "CRICUT"]) expect(files.get("How to install.txt")!.toString()).toContain(program);
    expect(fontsIn(files.get("José & Søn for iPhone and iPad.mobileconfig")!).map((f) => f.length)).toEqual(["Light", "Regular", "Bold"].map((s) => files.get(`${name(s)}.ttf`)!.length));
  });

  it("all styles of a family have the same line height, also where the bold reaches higher", async () => {
    const tall = (s: FontSpec): FontSpec => ({ ...s, glyphs: s.glyphs.map((g) => ({ ...g, outline: g.outline.map((r) => r.map((c) => c.map(([x, y]) => [x, y * 3]) as typeof c)) })) });
    const heights = await Promise.all(level([abc("Ann"), tall(abc("Ann", "Bold"))]).map(async (s) => { const { usWinAscent, usWinDescent } = opentype.parse((await compileFont(s, "ttf")).buffer).tables.os2; return [usWinAscent, usWinDescent]; }));
    expect(heights[1]).toEqual(heights[0]);
    expect(heights[0][0]).toBeGreaterThan(1000);
  });

  it("a phone sees one and the same font in the single profile and in the zip, whatever the name was typed like", async () => {
    const file = await compileFont(abc("Ann 🙂"), "ttf");
    expect(idsIn(iphoneProfile(file, "Ann 🙂"))).toEqual(idsIn(iphoneProfile(file, "Ann")));
  });

  it("a phone replaces an older version of the same font and keeps fonts with other names", async () => {
    const [mine, better, other] = await Promise.all([abc("Tom & Ann"), font("Tom & Ann", [letter("a")]), abc("Tom")].map((s) => compileFont(s, "ttf")));
    const first = iphoneProfile(mine, "Tom & Ann");
    expect(fontsIn(first)[0].equals(mine)).toBe(true);
    expect(Buffer.from(first).toString()).toContain("<string>Tom &#38; Ann</string>");
    expect(idsIn(iphoneProfile(better, "Tom & Ann"))).toEqual(idsIn(first));
    for (const id of idsIn(iphoneProfile(other, "Tom"))!) expect(idsIn(first)).not.toContain(id);
  });
});

describe("what Windows, Macs and iPhones rely on", () => {
  it.each(["ttf", "otf"] as const)("the %s has room for its tallest and deepest letters, and says truly where each letter starts", async (format) => {
    const spec = abc("Test"), b = Buffer.from(await compileFont(spec, format)), at = (tag: string) => { for (let i = 12; ; i += 16) if (b.toString("latin1", i, i + 4) === tag) return b.readUInt32BE(i + 8); };
    const [head, hhea, os2, hmtx] = ["head", "hhea", "OS/2", "hmtx"].map(at), yMin = b.readInt16BE(head + 38), yMax = b.readInt16BE(head + 42);
    expect(b.readInt16BE(hhea + 6)).toBe(-Math.abs(spec.descender));
    expect(b.readInt16BE(hhea + 6)).toBeLessThan(0);
    expect(b.readUInt16BE(os2 + 74)).toBeGreaterThanOrEqual(yMax);
    expect(b.readUInt16BE(os2 + 76)).toBeGreaterThanOrEqual(-yMin);
    const font = opentype.parse(new Uint8Array(b).buffer);
    for (let i = 0; i < font.glyphs.length; i++) {
      const box = font.glyphs.get(i).getBoundingBox();
      expect(Math.abs(b.readInt16BE(hmtx + i * 4 + 2) - Math.round(box.x1)), `glyph ${i}`).toBeLessThanOrEqual(1);
    }
  });
  it("the file for the iPhone is a profile that holds fonts", async () => {
    const text = Buffer.from(iphoneProfile([plainFile, plainFile], "Mia")).toString("utf8"), kinds = [...text.matchAll(/<key>PayloadType<\/key>\s*<string>([^<]*)<\/string>/g)].map((m) => m[1]).sort();
    expect(kinds).toEqual(["Configuration", "com.apple.font", "com.apple.font"]);
  });
});
