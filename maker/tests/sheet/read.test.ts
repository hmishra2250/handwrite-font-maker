import sharp from "sharp";
import { expect, test } from "vitest";
import { bounds } from "@/lib/pen/geom";
import { layoutSheet, looksLikeSheet, readSheet, type SheetRead } from "@/lib/sheet";
import type { Vec } from "@/lib/types";
import { photo, written } from "./picture";

const [page] = layoutSheet("custom", "nloiwvé"), cell = (ch: string) => page.cells.findIndex((c) => c.ch === ch);
const UPRIGHT: Vec[] = [[75, 50], [925, 75], [940, 1270], [50, 1250]];
/** Letters as a person would write them, in millimetres from the left side of the cell and from the baseline. */
const round = (cx: number, cy: number, r: number): Vec[] => Array.from({ length: 33 }, (_, i): Vec => [cx + r * Math.sin((i / 16) * Math.PI), cy + r * Math.cos((i / 16) * Math.PI)]);
const WAYS: Record<string, Vec[][]> = {
  n: [[[5, 4], [5, 0]], [[5, 3], [6, 4], [7.5, 4], [8, 3], [8, 0]]], l: [[[7, 7], [7, 0]]], o: [round(7, 2, 2)], i: [[[7, 4], [7, 0]], [[7, 5.8], [7.05, 5.8]]],
  w: [[[4, 4], [5.5, 0], [7, 3.5], [8.5, 0], [10, 4]]], v: [[[5, 4], [7, 0], [9, 4]]], é: [[[5.2, 2], [8.8, 2.2], [8, 4], [6, 4], [5.2, 2], [6, 0], [8.8, 0.4]], [[7, 5], [8.2, 6.2]]],
};
const all = (ways = WAYS) => Object.entries(ways).flatMap(([ch, strokes]) => written(page, cell(ch), strokes));
const good = (read: SheetRead) => (read.ok ? read : expect.fail(`not read: ${read.why}`));
const size = (read: SheetRead, ch: string) => bounds(good(read).letters.find((l) => l.ch === ch)!.ink);

test("reads every letter from a tilted photo, any way up", async () => {
  for (const corners of [UPRIGHT, [UPRIGHT[2], UPRIGHT[3], UPRIGHT[0], UPRIGHT[1]]]) {
    const taken = await photo(page, all(), corners), read = good(readSheet(...taken));
    expect(looksLikeSheet(...taken)).toBe(true);
    expect(read.letters.map((l) => l.ch).join("")).toBe("nloiwvé");
    expect(read.empty).toEqual([]);
    expect(read.letters.flatMap((l) => l.flags ?? [])).toEqual([]);
    // Heights as written: the x-height is 4 mm and l is 7 mm tall, with half a pen above and below.
    const [n, l, i] = ["n", "l", "i"].map((ch) => size(read, ch));
    expect(l.h / n.h).toBeCloseTo(7.6 / 4.6, 1);
    expect(i.h / n.h).toBeCloseTo(6.4 / 4.6, 1);
    for (const { ink } of read.letters) expect(Math.abs(bounds(ink).y)).toBeLessThan(60);
  }
});

test("reads a sheet that fills the photo so tightly that all four marks lose a part", async () => {
  // The photo is 181 mm wide and ends 1.5 mm beyond the middle of the marks, which are 8 mm wide.
  const S = 1000 / 181, corners = [[-14.5, 3], [195.5, 3], [195.5, 300], [-14.5, 300]].map(([x, y]): Vec => [x * S, y * S]), taken = await photo(page, all(), corners, 1000, Math.round(303 * S));
  expect(looksLikeSheet(...taken)).toBe(true);
  expect(good(readSheet(...taken)).letters.map((l) => l.ch).join("")).toBe(Object.keys(WAYS).join(""));
});

test("reads a sheet with one corner out of the photo", async () => {
  const read = good(readSheet(...(await photo(page, all(), [[-65, -120], [840, -40], [900, 1240], [-10, 1180]]))));
  expect(read.letters.map((l) => l.ch).join("")).toBe("nloiwvé");
});

test("keeps ink that sticks out of its cell, and an accent near the side", async () => {
  const wide: Vec[][] = [[[-1, 4], [3, 0], [7, 3.5], [11, 0], [15.3, 4]]], ways = { ...WAYS, w: wide, é: [WAYS.é[0], [[0.5, 5], [1.5, 6.2]]] as Vec[][] };
  const read = readSheet(...(await photo(page, all({ w: ways.w, o: WAYS.o }), UPRIGHT)));
  expect(good(read).letters.map((l) => l.ch).join("")).toBe("ow");
  expect(size(read, "w").w / size(read, "o").w).toBeCloseTo(16.9 / 4.6, 1);
});

test("cuts letters that touch and says so", async () => {
  const joined: Vec[][] = [...all({ n: WAYS.n, l: WAYS.l }), ...written(page, cell("n"), [[[8, 1], [page.cells[1].w + 7, 1]]])], { letters } = good(readSheet(...(await photo(page, [...joined, ...all({ o: WAYS.o })], UPRIGHT))));
  expect(letters.map((l) => [l.ch, l.flags])).toEqual([["n", ["touching"]], ["l", ["touching"]], ["o", undefined]]);
});

test("cuts a tail from the letter it touches in the row below", async () => {
  // The first and the fourteenth cell are the first of their rows.
  const [two] = layoutSheet("custom", "gabcdefhijklmtu"), tail: Vec[] = [[7, 4], [7, -18.4]], ways: [string, Vec[][]][] = [["g", [round(5, 2, 2), tail]], ["t", [[[7, 6], [7, 0]], [[4.5, 4], [9.5, 4]]]], ["u", WAYS.n]];
  const { letters } = good(readSheet(...(await photo(two, ways.flatMap(([ch, s]) => written(two, two.cells.findIndex((c) => c.ch === ch), s)), UPRIGHT))));
  expect(letters.map((l) => [l.ch, l.flags])).toEqual([["g", ["touching"]], ["t", ["touching"]], ["u", undefined]]);
});

test("copes with a line that runs out into the margin", async () => {
  const long: Vec[][] = [[[-9, 1], [8, 1]], ...WAYS.n], { letters } = good(readSheet(...(await photo(page, all({ n: long, o: WAYS.o, w: WAYS.w }), UPRIGHT))));
  expect(letters.map((l) => l.ch).join("")).toBe("now");
});

test("says why when there is nothing to read", async () => {
  expect(readSheet(...(await photo(page, [], UPRIGHT)))).toEqual({ ok: false, why: "empty" });
  // Only the upper half of the sheet is in the photo, and the code is at the bottom.
  expect(readSheet(...(await photo(page, all(), [[50, 70], [940, 50], [955, 1750], [35, 1760]])))).toEqual({ ok: false, why: "corner-missing" });
  for (const [w, h] of [[900, 700], [1, 1], [5, 1300]]) {
    const bare = new Uint8ClampedArray(w * h * 4).fill(200);
    expect(readSheet(bare, w, h)).toEqual({ ok: false, why: "no-sheet" });
    expect(looksLikeSheet(bare, w, h)).toBe(false);
  }
});

test("does not take a QR code for the marks of a sheet", async () => {
  const eye = (x: number, y: number) => `<path d="M${x} ${y}h140v140h-140zm20 20v100h100v-100z" fill-rule="evenodd"/><path d="M${x + 40} ${y + 40}h60v60h-60z"/>`, w = 1000, h = 1000;
  const { data } = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><path d="M0 0H${w}V${h}H0z" fill="#ddd"/>${eye(100, 100)}${eye(760, 100)}${eye(100, 760)}</svg>`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect(looksLikeSheet(data, w, h)).toBe(false);
});
