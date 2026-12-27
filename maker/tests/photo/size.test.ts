import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { firstLook, usualHeight } from "@/lib/photo/frame";
import { cutPieces } from "@/lib/photo/pieces";
import { map8 } from "@/lib/photo/raster";

/** Rows of letters 27 points high in a thin line, on paper with grain. `ink` is how dark the pen is, from 0 to 1. */
async function page(ink: number, grain: number) {
  const one = ["M0 27V0M0 14Q9 6 14 14V27", "M14 18A7 8 0 1 0 14 21M14 10V27", "M0 0L8 27L16 0", "M2 2H16M9 2V27M2 27H16", "M15 4A8 12 0 1 0 15 23"], w = 900, h = 700, grey = Math.round(235 * (1 - ink));
  const strokes = Array.from({ length: 5 * 26 }, (_, i) => `<path transform="translate(${70 + (i % 26) * 29} ${90 + 70 * Math.floor(i / 26)})" d="${one[(i * 7) % 5]}"/>`).join("");
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="rgb(235,235,235)"/><g fill="none" stroke="rgb(${grey},${grey},${grey})" stroke-width="2.2">${strokes}</g></svg>`)).blur(0.6).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let s = 7;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff), out = new Uint8Array(data);
  for (let i = 0; i < out.length; i += 4) {
    const v = Math.max(0, Math.min(255, out[i] + (rnd() + rnd() + rnd() - 1.5) * 2 * grain * 235));
    out[i] = out[i + 1] = out[i + 2] = v;
  }
  return { out, w, h };
}
/** The heights the app will try for this page. */
const guessed = async (ink: number, grain: number) => {
  const { out, w, h } = await page(ink, grain), { rough, other, k } = firstLook(out, w, h);
  return [rough, other].flatMap((r) => (r ? [usualHeight(r.list.map((b) => (b.y1 - b.y0 + 1) * k))] : []));
};

describe("how large the writing is", () => {
  const right = (v: number) => v > 22 && v < 34;
  it("is clear for a dark pen, so that only one size is tried", async () => {
    const all = await guessed(0.8, 0.01);
    expect(all).toHaveLength(1);
    expect(all.every(right)).toBe(true);
  });
  it("is among the sizes tried for a faint pencil that breaks up in the grain of the paper", async () => {
    // The letters are 27 high. Without following the faint parts, the first page gave 8 and the second nothing at all.
    for (const [ink, grain] of [[0.3, 0.042], [0.26, 0.042]]) expect((await guessed(ink, grain)).some(right)).toBe(true);
  });
});

describe("lines written so close that they touch", () => {
  it("are parted, although two joined letters are hardly taller than one with a long tail", () => {
    // Boxes 40 high and 46 apart. Every other one is joined to the one below it by a short stroke.
    const on = map8(900, 160), box = (x: number, y: number) => {
      for (let v = 0; v < 40; v++) for (let u = 0; u < 28; u++) if (u < 5 || u > 22 || v < 5 || v > 34) on.d[(y + v) * on.w + x + u] = 1;
    };
    for (let i = 0; i < 18; i++) {
      box(20 + i * 48, 30), box(20 + i * 48, 76);
      if (i % 2) for (let v = 70; v < 76; v++) for (let u = 0; u < 4; u++) on.d[v * on.w + 30 + i * 48 + u] = 1;
    }
    const p = cutPieces(on, null, 46, 5);
    expect(p.lines).toBe(2);
    const ink = [0, 1].map((k) => p.list.filter((q) => q.line === k).reduce((s, q) => s + q.size, 0));
    expect(Math.min(...ink) / Math.max(...ink)).toBeGreaterThan(0.9);
    expect(p.list.filter((q) => q.line === 0).every((q) => q.y1 < 80)).toBe(true);
    expect(p.list.filter((q) => q.line === 1).every((q) => q.y0 > 66)).toBe(true);
  });
});

describe("rows of capitals", () => {
  // Two rows 60 apart with letters 34 high. In one place the upper letter sits a little low and the lower one a little high, so that they touch.
  const rows = (touch: boolean) => {
    const on = map8(900, 180), box = (x: number, y: number) => {
      for (let v = 0; v < 34; v++) for (let u = 0; u < 24; u++) if (u < 5 || u > 18 || v < 5 || v > 28) on.d[(y + v) * on.w + x + u] = 1;
    };
    for (let i = 0; i < 13; i++) {
      const near = touch && i === 7;
      box(20 + i * 60, near ? 41 : 30), box(20 + i * 60, near ? 81 : 90);
      if (near) for (let v = 74; v < 82; v++) for (let u = 0; u < 5; u++) on.d[v * on.w + 30 + i * 60 + u] = 1;
    }
    return cutPieces(on, null, 46, 5);
  };
  const ink = (p: ReturnType<typeof cutPieces>, i: number) => [0, 1].map((k) => p.list.filter((q) => q.line === k && q.x0 >= 15 + i * 60 && q.x1 <= 50 + i * 60).reduce((n, q) => n + q.size, 0));
  it("are parted where one letter hangs on to the one below", () => {
    const p = rows(true);
    expect(p.lines).toBe(2);
    expect(Math.min(...ink(p, 7))).toBeGreaterThan(0.75 * Math.max(...ink(p, 7)));
  });
  it("stay as they are where no letters touch", () => {
    const p = rows(false), whole = ink(p, 0)[0];
    for (let i = 0; i < 13; i++) expect(ink(p, i)).toEqual([whole, whole]);
  });
});

describe("a text whose number of lines is known", () => {
  it("gets no line of its own for loose tails between two lines", () => {
    // Three lines, 90 and 74 apart, letters 34 high, and halfway under the first one broken-off tails, as a printed line through g and y leaves them.
    const on = map8(1000, 300), block = (x: number, y: number, w: number, h: number) => {
      for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (u < 5 || u >= w - 5 || v < 5 || v >= h - 5) on.d[(y + v) * on.w + x + u] = 1;
    };
    for (const y of [30, 120, 194]) for (let i = 0; i < 20; i++) block(20 + i * 48, y, 28, 34);
    for (let i = 0; i < 6; i++) block(40 + i * 150, 81, 14, 22);
    const free = cutPieces(on, null, 46, 5), told = cutPieces(on, null, 46, 5, undefined, 1, 3);
    expect(free.lines).toBe(4);
    expect(told.lines).toBe(3);
    // Someone who breaks the lines in other places keeps them all.
    expect(cutPieces(on, null, 46, 5, undefined, 1, 1).lines).toBe(4);
  });
});
