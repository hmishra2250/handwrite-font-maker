import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { bounds } from "@/lib/pen/geom";
import { COPY_LINES } from "@/lib/lines";
import { readText } from "@/lib/photo/align";
import { readPhoto } from "@/lib/photo";
import { attempt } from "@/lib/photo/attempt";
import { firstLook } from "@/lib/photo/frame";
import { findPaper } from "@/lib/photo/paper";
import { makeReader, READERS, together } from "@/lib/photo/reader";
import { letter } from "../glyphs/person";

const file = (name: string) => { const b = readFileSync(path.resolve(__dirname, "../../public", name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const reader = together(READERS.map((f) => makeReader(file(f))));
const W = 900, H = 1200, SHEET = [[90, 60], [810, 60], [810, 1140], [90, 1140]], LINES = ["the quick brown fox jumps", "over the lazy dog in a box", "A C E H I L M N O T V Y"], text = readText(LINES);
/** Three lines at the top of a sheet that lies on a table, in light and shade. `shade`: from which height, how steep, how deep down, how dark (1 is black) and how soft its rim is. */
async function photo(table: string, shade: { from: number; steep?: number; deep?: number; dark: number; soft: number }, writing = true) {
  const paths: string[] = [], turns = new Map<string, number>(), SCALE = 0.052;
  if (writing) LINES.forEach((line, row) => {
    let x = 170;
    for (const ch of line) {
      if (ch === " ") { x += 260 * SCALE; continue; }
      const nth = turns.get(ch) ?? 0, { ink } = letter(ch, nth);
      turns.set(ch, nth + 1);
      paths.push(ink.map((r) => "M" + r.map(([u, v]) => `${(x + u * SCALE).toFixed(1)} ${(190 + 70 * row - v * SCALE).toFixed(1)}`).join("L") + "z").join(""));
      x += (bounds(ink).w + 90) * SCALE;
    }
  });
  const { from, steep = 0, deep = 3000, dark, soft } = shade, grey = Math.round(255 * (1 - dark)), svg = (s: string) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${s}</svg>`);
  const over = await sharp(svg(`<rect width="100%" height="100%" fill="#fff"/><rect x="-2000" width="4900" height="${deep}" transform="translate(0 ${from}) rotate(${steep})" fill="rgb(${grey},${grey},${grey})"/>`)).blur(soft).png().toBuffer();
  return sharp(svg(`<rect width="100%" height="100%" fill="${table}"/><path d="M${SHEET.map((p) => p.join(" ")).join("L")}z" fill="#ddd9cf"/><path d="${paths.join("")}" fill="#1c1c26"/>`)).composite([{ input: over, blend: "multiply" }]).blur(0.6).ensureAlpha().raw().toBuffer();
}
const CASES: [string, string, Parameters<typeof photo>[1]][] = [
  ["the upper half in the shade, on a dark table", "#1c1b1a", { from: -900, deep: 1350, dark: 0.6, soft: 3, steep: -20 }],
  ["a band of shade, on wood", "#99703f", { from: 330, deep: 300, dark: 0.6, soft: 3, steep: 25 }],
  ["a band of shade with a soft rim, on grey", "#3b3a38", { from: 520, deep: 300, dark: 0.45, soft: 12 }],
  ["a band of shade, on blue cloth", "#54607a", { from: 520, deep: 300, dark: 0.6, soft: 3 }],
];

describe("a sheet that lies partly in the shade", () => {
  it.each(CASES)("is found as a whole: %s", async (_, table, shade) => {
    const { corners } = findPaper(await photo(table, shade), W, H);
    expect(corners).toBeDefined();
    corners!.forEach(([x, y], i) => expect(Math.hypot(x - SHEET[i][0], y - SHEET[i][1])).toBeLessThan(16));
  });
  it("is no larger than without the shade", async () => {
    const { corners } = findPaper(await photo("#d8d5cf", { from: 2000, dark: 0.5, soft: 3 }), W, H);
    corners?.forEach(([x, y], i) => expect(Math.hypot(x - SHEET[i][0], y - SHEET[i][1])).toBeLessThan(16));
  });
  it("is still an empty sheet when nothing is written on it", async () => {
    expect(firstLook(await photo("#1c1b1a", CASES[0][2], false), W, H).rough).toBeNull();
  });
  it.each([0, 14])("is read in the whole photo when table and paper look alike and the shade leans %i degrees", async (steep) => {
    // Only the lower part looks like a sheet then, and the writing is in the upper one.
    const data = await photo("#c6c2b8", { from: -900, deep: steep ? 1080 : 1350, dark: 0.5, soft: 4, steep }), read = attempt(data, W, H, firstLook(data, W, H), text, reader);
    expect(read).not.toBeNull();
    expect(read!.alignment.matches.length).toBeGreaterThan(0.9 * text.chars.length);
  });
  it("is not the small light picture that is glued on it", () => {
    // Grey paper that fills the photo, with something light in the corner that leans a little.
    const data = new Uint8Array(W * H * 4).fill(255);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.fill(x > 20 - y * 0.05 && x < 420 && y > 8 && y < 380 ? 236 : 150, (y * W + x) * 4, (y * W + x) * 4 + 3);
    const { inside } = findPaper(data, W, H);
    expect(inside.d.reduce((sum, v) => sum + v, 0) / inside.d.length).toBeGreaterThan(0.9);
  });
});

describe("light writing on a dark ground", () => {
  // The six lines written on a dark page in a notes app. The gaps between the light strokes look like dark writing at first.
  it("is read from a note on a tablet", async () => {
    const { data, info } = await sharp(path.resolve(__dirname, "dark-note.jpg")).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), six = readText([...COPY_LINES]);
    expect(attempt(data, info.width, info.height, firstLook(data, info.width, info.height), six, reader)?.alignment.matches.length).toBeGreaterThan(0.95 * six.chars.length);
  });
  it("is not seen in a dim photo with a shadow on it", async () => {
    for (const [, table, shade] of CASES) {
      const data = new Uint8Array(await photo(table, shade)).map((v, i) => (i % 4 === 3 ? 255 : v * 0.42)), read = attempt(data, W, H, firstLook(data, W, H), text, reader);
      expect(read?.alignment.matches.length, table).toBeGreaterThan(0.9 * text.chars.length);
    }
  });
  it("is not looked for on a dark table without writing", async () => {
    for (const table of ["#1c1b1a", "#99703f", "#c6c2b8"]) expect(firstLook(await photo(table, { from: 3000, dark: 0.1, soft: 1 }, false), W, H).rough).toBeNull();
  });
  it("is read the right way up when the shadow itself has four straight rims and looks more like a sheet than the sheet", async () => {
    // The sheet fills the picture, so that none of its own edges can be seen. Only the shadow has four, and hardly anything is written in it.
    const bright = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="M250 385L700 300L820 1100L330 1130z" fill="#5d5959"/></svg>`);
    const words = await sharp(await photo("#ddd9cf", { from: 2000, dark: 0.1, soft: 1 }), { raw: { width: W, height: H, channels: 4 } }).composite([{ input: await sharp(bright).blur(3).png().toBuffer(), blend: "multiply" }]).raw().toBuffer();
    for (const turn of [0, 2]) {
      const data = turn ? await sharp(words, { raw: { width: W, height: H, channels: 4 } }).rotate(180).raw().toBuffer() : words, r = readPhoto(data, W, H, LINES, reader);
      expect(r, `turned by ${turn}`).toMatchObject({ ok: true, turn });
      expect(r.ok && r.letters.length).toBeGreaterThan(0.9 * text.chars.length);
    }
  });
});
