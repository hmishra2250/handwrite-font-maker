import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { COPY_LINES } from "@/lib/lines";
import { bounds } from "@/lib/pen/geom";
import { readPhoto, type PhotoRead } from "@/lib/photo";
import { lookWith, readText } from "@/lib/photo/align";
import { makeCutter, recut } from "@/lib/photo/cut";
import { makeReader, READERS, together } from "@/lib/photo/reader";
import { sureOf } from "@/lib/photo/sure";
import type { Match } from "@/lib/photo/align";
import { ASK } from "@/lib/photo/trace";
import { letter } from "../glyphs/person";

const file = (name: string) => { const b = readFileSync(path.resolve(__dirname, "../../public", name)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
const reader = together(READERS.map((f) => makeReader(file(f)))), cutter = makeCutter(file("cutter.bin"))!;
const LINES = ["the quick brown fox jumps over", "the lazy dog in a cosy box", "A C E H I L M N O T V Y", "0 1 2"], SHORT = LINES.slice(0, 2), WIDE = 1500, SCALE = 0.115;

/** A page written by the hand of person.ts on blue lines, darker towards one side. `apart` is the gap between letters in font units; below zero they run into each other. */
async function write({ lines = LINES, apart = 70, turn = 0 } = {}) {
  const paths: string[] = [], sizes: { ch: string; w: number; h: number }[] = [], turns = new Map<string, number>(), high = 150 * lines.length + 120;
  lines.forEach((line, row) => {
    let x = 90;
    for (const ch of line) {
      if (ch === " ") { x += 260 * SCALE; continue; }
      const nth = turns.get(ch) ?? 0, { ink } = letter(ch, nth), b = bounds(ink);
      turns.set(ch, nth + 1);
      paths.push(ink.map((r) => "M" + r.map(([u, v]) => `${(x + u * SCALE).toFixed(1)} ${(150 * (row + 1) - v * SCALE).toFixed(1)}`).join("L") + "z").join(""));
      sizes.push({ ch, w: b.w, h: b.h });
      x += (b.w + apart) * SCALE;
    }
  });
  const rules = Array.from({ length: Math.floor(high / 50) }, (_, i) => `<path d="M0 ${50 * i + 3}H${WIDE}" stroke="#a9c4e6" stroke-width="2"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDE}" height="${high}"><defs><linearGradient id="g"><stop stop-color="#f4f1ea"/><stop offset="1" stop-color="#a9a6a0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${rules}<path d="${paths.join("")}" fill="#22264a"/></svg>`;
  const { data, info } = await sharp(await sharp(Buffer.from(svg)).blur(0.8).png().toBuffer()).rotate(90 * turn).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, sizes, lines };
}
type Page = Awaited<ReturnType<typeof write>>;
const read = (p: Page, lines: readonly string[] = p.lines, withCutter = true) => readPhoto(p.data, p.w, p.h, lines, reader, "p1", undefined, false, withCutter ? cutter : null);
const good = (r: PhotoRead) => (r.ok ? r : expect.fail(`not read: ${r.why}`));
/** The characters whose letter came out about as wide and high as it was written. */
function whole(r: PhotoRead, { sizes }: Page) {
  const { letters, alignment } = good(r);
  return letters.filter((l) => {
    const was = sizes[alignment.matches[Number(l.id.slice(3))].at], b = bounds(l.ink), k = 440 / 450;
    return was.ch === l.ch && Math.abs(b.h * k - was.h) < 45 + 0.12 * was.h && Math.abs(b.w * k - was.w) < 45 + 0.12 * was.w;
  }).length;
}

describe("reading a photo", () => {
  it("finds every letter on lined paper in uneven light", async () => {
    const page = await write(), r = good(read(page));
    expect(r.letters).toHaveLength(page.sizes.length);
    expect(whole(r, page)).toBeGreaterThanOrEqual(page.sizes.length - 2);
    // Hardly a question about writing as plain as this.
    expect(r.letters.filter((l) => l.flags?.includes("unsure")).length).toBeLessThan(6);
  });

  it("reads it sideways and on its head", async () => {
    for (const turn of [1, 2]) {
      const page = await write({ lines: SHORT.slice(0, 1), turn }), r = good(read(page));
      expect(r.turn, `turned by ${turn}`).toBe((4 - turn) % 4);
      expect(whole(r, page), `turned by ${turn}`).toBeGreaterThanOrEqual(page.sizes.length - 3);
    }
  });

  it("parts letters that run into each other, better with the cutting network", async () => {
    const page = await write({ lines: SHORT, apart: -35 }), plain = whole(read(page, page.lines, false), page), cut = whole(read(page), page);
    expect(cut).toBeGreaterThan(plain);
    expect(cut).toBeGreaterThan(0.85 * page.sizes.length);
  });

  it("leaves a letter its ink when its only piece also belongs to its neighbour", async () => {
    const { pieces, alignment, frame } = good(read(await write({ lines: SHORT.slice(1) }))), text = readText(SHORT.slice(1)), [first, second] = alignment.matches;
    // As after an earlier cut: the second letter has a piece of its own and shares the only one of the first.
    const shared = { ...alignment, matches: [{ ...first, pieces: first.pieces.slice(0, 1) }, { ...second, pieces: [first.pieces[0], ...second.pieces] }, ...alignment.matches.slice(2)] };
    // Nothing is good enough to be changed, so everything has to stay as it was.
    const again = recut(pieces, shared, text, cutter, (p) => lookWith(p, reader, frame.pen, frame.size), frame.pen, frame.size, Infinity).alignment;
    expect(again.matches.slice(0, 2).map((m) => m.pieces.length)).toEqual(shared.matches.slice(0, 2).map((m) => m.pieces.length));
  });

  it("takes nothing from rows that are not in the text", async () => {
    const page = await write({ lines: [...SHORT, "we met five kind men in june", "and gave them milk with honey", "so they sang until the moon"] }), r = good(read(page, SHORT)), rows = r.alignment.matches.map((m) => m.line);
    expect(Math.max(...rows)).toBeLessThan(2);
    expect(r.letters.length).toBeGreaterThan(0.9 * SHORT.join("").replace(/ /g, "").length);
  });

  it("finds every character in the example photo on the website", async () => {
    // Its quotation marks are written high up, close to the digits above, and were once left out.
    const { data, info } = await sharp(path.resolve(__dirname, "../../public/example.jpg")).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), r = good(readPhoto(data, info.width, info.height, COPY_LINES, reader, "p1", undefined, false, cutter)), has = new Set(r.letters.map((l) => l.ch));
    expect(readText(COPY_LINES).chars.map((c) => c.ch).filter((c) => !has.has(c))).toEqual([]);
  });

  it("shows a sign of life with every further reading, and never goes back a step", async () => {
    // Another text takes the most work: other sizes and the other way up are tried too. After 120 silent seconds the app gives up.
    const page = await write(), steps: string[] = [], order = ["paper", "ink", "pieces", "reading", "matching", "tracing"];
    readPhoto(page.data, page.w, page.h, ["pack my box with five dozen", "liquor jugs and mend it", "B D F G J K P Q R S"], reader, "p1", (s) => steps.push(s), false, cutter);
    const at = steps.map((s) => order.indexOf(s));
    expect(at).toEqual([...at].sort((x, y) => x - y));
    expect(steps.filter((s) => s === "matching").length).toBeGreaterThan(6);
  });

  it("notices when the page says something else", async () => {
    const r = read(await write(), ["pack my box with five dozen", "liquor jugs and mend it", "B D F G J K P Q R S", "9 8 7"]);
    expect(r).toMatchObject({ ok: false, why: "other-text" });
  });
});

describe("advice and second chances", () => {
  it("marks a letter that the edge of the photo cuts, and letters that touch", async () => {
    const page = await write({ lines: SHORT }), sharpness = sharp(Buffer.from(page.data), { raw: { width: page.w, height: page.h, channels: 4 } });
    const edge = Math.round(90 + 110 * SCALE), cut = await sharpness.extract({ left: edge, top: 0, width: page.w - edge, height: page.h }).raw().toBuffer();
    expect(good(readPhoto(cut, page.w - edge, page.h, SHORT, reader, "p1", undefined, false, cutter)).letters.some((l) => l.flags?.includes("cut-off"))).toBe(true);
    const tight = good(read(await write({ lines: SHORT, apart: -35 }))), loose = good(read(page)), touching = (r: typeof loose) => r.letters.filter((l) => l.flags?.includes("touching")).length;
    expect(touching(tight)).toBeGreaterThan(10);
    expect(touching(loose)).toBe(0);
  });
  it("reads a page that says something else when it is told to, and learns the spacing of an ordinary one", async () => {
    const page = await write(), other = ["pack my box with five dozen", "liquor jugs and mend it", "B D F G J K P Q R S", "9 8 7"];
    expect(readPhoto(page.data, page.w, page.h, other, reader, "p1", undefined, false, cutter)).toMatchObject({ ok: false, why: "other-text" });
    expect(readPhoto(page.data, page.w, page.h, other, reader, "p1", undefined, true, cutter).ok).toBe(true);
    expect(good(read(page)).rhythm!.pairs.length).toBeGreaterThan(20);
  });
});

describe("how sure we are", () => {
  const fine: Match = { at: 0, ch: "a", pieces: [1], line: 0, chance: 0.98, whole: 0.97, place: 0.8, belief: 0.99, clear: 0.9998 };
  /** As if it stood on a good page, with good neighbours, all found, and nothing left over. */
  const clues = (m: Match, more: Partial<Record<"near" | "gone" | "loose" | "parts", number>> = {}) => [m.belief, m.chance, m.whole, m.place, m.clear ?? 0, more.near ?? 4, more.gone ?? 0, more.loose ?? 0, 0, more.parts ?? 0, 0.8];
  const sure = (m: Match, more = {}) => sureOf(m, clues(m, more));
  it("asks when the reader or the cutting network speaks clearly against a letter", () => {
    expect(sure(fine)).toBeGreaterThan(ASK);
    expect(sure({ ...fine, clear: 0.3 })).toBeLessThan(sure(fine));
    expect(sure({ ...fine, clear: 0.3, chance: 0.6, whole: 0.6 })).toBeLessThan(ASK);
    expect(sure({ ...fine, whole: 0.001, chance: 0.001, belief: 0.01 })).toBeLessThan(ASK);
  });
  it("asks when the page speaks against it: a neighbour or a part of it was not found", () => {
    // How much each clue counts changes whenever the trees are grown anew; which way it counts must not.
    const fair = { ...fine, chance: 0.8, whole: 0.8, clear: 0.99 };
    for (const against of [{ gone: 1 }, { parts: -1 }, { gone: 1, near: 0 }, { loose: 5 }]) expect(sure(fair, against), JSON.stringify(against)).toBeLessThan(sure(fair));
    expect(sure({ ...fair, chance: 0.5, whole: 0.6, belief: 0.8, clear: 0.97 }, { gone: 1, near: 0, loose: 5 })).toBeLessThan(ASK);
  });
  it("never leaves the range, with or without the cutting network", () => {
    for (const v of [0, 0.5, 1]) for (const clear of [v, undefined]) {
      const s = sure({ ...fine, chance: v, whole: v, place: v, belief: v, clear });
      expect(s).toBeGreaterThan(0);
      expect(s).toBeLessThan(1);
    }
  });
});
