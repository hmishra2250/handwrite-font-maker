import { describe, expect, it } from "vitest";
import { readText, type Alignment, type Look, type Match } from "@/lib/photo/align";
import { CLASSES, NOT_A_LETTER } from "@/lib/photo/classes";
import type { Piece, Pieces } from "@/lib/photo/pieces";
import { regain } from "@/lib/photo/regain";

type Box = [x: number, y: number, w: number, h: number, line: number];
const PEN = 5, SIZE = 46, page = (boxes: Box[]): Pieces => {
  const list = boxes.map(([x, y, w, h, line], i): Piece => ({ id: i + 1, line, x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, size: w * h, mid: x + w / 2, prev: 0, next: 0 }));
  return { map: new Int32Array(0), w: 400, h: 200, list, lines: 2, lean: 0, middles: [() => 40, () => 130] };
};
const found = (matches: Match[], left: number[]): Alignment => ({ matches, left, cost: 0, lines: [55, 145].map((y) => ({ base: () => y, xHeight: 28, sure: true })) });
/** A reader that knows these groups of pieces and takes everything else for no letter. */
const reader = (knows: Record<string, string>): Look => (groups) => {
  const n = CLASSES.length + 1, out = new Float32Array(groups.length * n);
  groups.forEach((g, k) => {
    const c = knows[String(g)];
    if (c) out[k * n + CLASSES.indexOf(c)] = 0.9;
    out[k * n + NOT_A_LETTER] = c ? 0.05 : 0.95;
  });
  return out;
};
const text = readText(["3 4", '( " )']), match = (at: number, pieces: number[], line: number): Match => ({ at, ch: text.chars[at].ch, pieces, line, chance: 0.5, whole: 0.5, place: 0.9, belief: 0.5 });
// "3 4" and below it "( )", with the two strokes of the quotation marks right under the 3.
const three: Box = [60, 20, 22, 34, 0], four: Box = [160, 20, 22, 34, 0], open: Box = [20, 100, 10, 50, 1], close: Box = [140, 100, 10, 50, 1], marks: Box[] = [[70, 88, 4, 14, 0], [80, 88, 4, 14, 0]], KNOWS = { 1: "3", 2: "4", 3: "(", 4: ")", "5,6": '"' };

describe("letters that were not found", () => {
  it("get their ink back from the row above, between their neighbours in the text", () => {
    const p = page([three, four, open, close, ...marks]), a = regain(p, found([match(0, [1], 0), match(1, [2], 0), match(2, [3], 1), match(4, [4], 1)], [5, 6]), text, reader(KNOWS), PEN, SIZE);
    expect(a.matches.map((m) => [m.ch, m.pieces, m.line])).toEqual([["3", [1], 0], ["4", [2], 0], ["(", [3], 1], ['"', [5, 6], 1], [")", [4], 1]]);
    expect(a.left).toEqual([]);
  });
  it("get it back from a letter that took it for a part of its own, if that reads well without", () => {
    const p = page([three, four, open, close, ...marks]), old = [match(0, [1, 5, 6], 0), match(1, [2], 0), match(2, [3], 1), match(4, [4], 1)];
    const a = regain(p, found(old, []), text, reader(KNOWS), PEN, SIZE);
    expect(a.matches.map((m) => m.pieces)).toEqual([[1], [2], [3], [5, 6], [4]]);
    expect(a.matches[0].chance).toBeGreaterThan(0.8);
    // The page that was handed in stays as it was.
    expect(old[0].pieces).toEqual([1, 5, 6]);
    const whole = regain(p, found(old, []), text, reader({ ...KNOWS, 1: "", "1,5,6": "3" }), PEN, SIZE);
    expect(whole.matches).toHaveLength(4);
  });
  it("get it back although a scrap of another letter lies in between", () => {
    const p = page([three, four, open, close, ...marks, [75, 80, 4, 8, 0]]), a = regain(p, found([match(0, [1, 7], 0), match(1, [2], 0), match(2, [3], 1), match(4, [4], 1)], [5, 6]), text, reader({ ...KNOWS, "1,7": "3" }), PEN, SIZE);
    expect(a.matches.map((m) => m.pieces)).toEqual([[1, 7], [2], [3], [5, 6], [4]]);
  });
  it("stay away where the ink is another letter, or lies elsewhere", () => {
    const old = [match(0, [1], 0), match(1, [2], 0), match(2, [3], 1), match(4, [4], 1)], p = page([three, four, open, close, ...marks]);
    expect(regain(p, found(old, [5, 6]), text, reader({ ...KNOWS, "5,6": "M" }), PEN, SIZE).left).toEqual([5, 6]);
    const right = page([three, four, open, close, [170, 88, 4, 14, 0], [180, 88, 4, 14, 0]]);
    expect(regain(right, found(old, [5, 6]), text, reader(KNOWS), PEN, SIZE).matches).toHaveLength(4);
  });
  it("never take the whole of another letter", () => {
    const p = page([[66, 88, 22, 14, 0], four, open, close]), a = regain(p, found([match(0, [1], 0), match(1, [2], 0), match(2, [3], 1), match(4, [4], 1)], []), text, reader({ ...KNOWS, 1: '"' }), PEN, SIZE);
    expect(a.matches.map((m) => m.ch).join("")).toBe("34()");
  });
});
