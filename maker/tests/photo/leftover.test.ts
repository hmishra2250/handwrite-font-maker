import { describe, expect, it } from "vitest";
import { readText, type Alignment, type Look, type Match } from "@/lib/photo/align";
import { CLASSES, NOT_A_LETTER } from "@/lib/photo/classes";
import { gather } from "@/lib/photo/leftover";
import type { Piece, Pieces } from "@/lib/photo/pieces";

const W = 300, H = 160, PEN = 5, SIZE = 46;
/** Pieces made of boxes: x, y, width, height and the line they are counted to. */
function page(boxes: [number, number, number, number, number][]): Pieces {
  const map = new Int32Array(W * H), list = boxes.map(([x, y, w, h, line], i): Piece => {
    for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) map[(y + v) * W + x + u] = i + 1;
    return { id: i + 1, line, x0: x, y0: y, x1: x + w - 1, y1: y + h - 1, size: w * h, mid: x + w / 2, prev: 0, next: 0 };
  });
  return { map, w: W, h: H, list, lines: 2, lean: 0, middles: [() => 40, () => 110] };
}
const text = readText(["ju"]), cls = (c: string) => CLASSES.indexOf(c), match = (at: number, ch: string, pieces: number[]): Match => ({ at, ch, pieces, line: 0, chance: 0.5, whole: 0.5, place: 0.9, belief: 0.5 });
const found = (matches: Match[], left: number[]): Alignment => ({ matches, left, cost: 0, lines: [0, 1].map((k) => ({ base: () => 55 + 70 * k, xHeight: 28, sure: true })) });
/** A reader that finds `good` in the groups given and is lukewarm about all others. */
const reader = (good: Record<string, string>): Look => (groups) => {
  const n = CLASSES.length + 1, out = new Float32Array(groups.length * n);
  groups.forEach((g, k) => {
    const c = good[String([...g].sort((a, b) => a - b))];
    out.fill(0.3 / n, k * n, (k + 1) * n);
    out[k * n + cls(c ?? "j")] = c ? 0.95 : 0.3, out[k * n + NOT_A_LETTER] = c ? 0.02 : 0.6;
  });
  return out;
};
// The stem of a j, a u beside it, and the tail of the j in two bits, which were counted to the next line.
const stem: [number, number, number, number, number] = [60, 28, 5, 30, 0], u: typeof stem = [80, 28, 22, 28, 0], one: typeof stem = [52, 60, 12, 10, 1], two: typeof stem = [40, 64, 11, 8, 1];

describe("ink that no letter wanted", () => {
  it("goes back to its letter, bit by bit or all at once", () => {
    const p = page([stem, u, one, two]), a = gather(p, found([match(0, "j", [1]), match(1, "u", [2])], [3, 4]), text, reader({ "1,3,4": "j", 2: "u" }), PEN, SIZE);
    expect(a.matches[0].pieces).toEqual([1, 3, 4]);
    expect(a.matches[1].pieces).toEqual([2]);
    expect(a.left).toEqual([]);
    expect(a.matches.some((m) => m.odd)).toBe(false);
  });
  it("makes the app ask about the letter next to it where it fits nowhere", () => {
    const p = page([stem, u, one, two]), a = gather(p, found([match(0, "j", [1]), match(1, "u", [2])], [3, 4]), text, reader({ 1: "j", 2: "u" }), PEN, SIZE);
    expect(a.matches[0].pieces).toEqual([1]);
    expect(a.matches[0].odd).toBe(true);
    expect(a.matches[1].odd).toBeUndefined();
    expect(a.left).toEqual([3, 4]);
  });
  it("leaves specks and far-away ink alone", () => {
    const p = page([stem, u, [70, 60, 2, 2, 0], [200, 100, 20, 20, 1]]), a = gather(p, found([match(0, "j", [1]), match(1, "u", [2])], [3, 4]), text, reader({ 1: "j", 2: "u" }), PEN, SIZE);
    expect(a.matches.map((m) => m.pieces)).toEqual([[1], [2]]);
    expect(a.matches.some((m) => m.odd)).toBe(false);
  });
  it("finds the dot of a j that drifted away", () => {
    const p = page([stem, u, [64, 8, 5, 5, 0]]), a = gather(p, found([match(0, "j", [1]), match(1, "u", [2])], [3]), text, reader({ "1,3": "j", 2: "u" }), PEN, SIZE);
    expect(a.matches[0].pieces).toEqual([1, 3]);
  });
  it("does not hang a letter that was not found on to another row", () => {
    // Below "nju" stands "nonn", with its o not found. The j reads a trace better with the o as its tail, which is no reason to take it.
    const two = readText(["nju", "nonn"]), p = page([[60, 28, 5, 48, 0], u, [20, 98, 22, 28, 1], [66, 64, 20, 22, 1], [98, 98, 22, 28, 1], [138, 98, 22, 28, 1], [24, 28, 22, 28, 0]]);
    const n = (at: number, id: number, line: number): Match => ({ ...match(at, "n", [id]), line }), a = found([n(0, 7, 0), match(1, "j", [1]), match(2, "u", [2]), n(3, 3, 1), n(5, 5, 1), n(6, 6, 1)], [4]);
    const look: Look = (groups) => {
      const size = CLASSES.length + 1, out = new Float32Array(groups.length * size);
      groups.forEach((g, k) => {
        const j = g.includes(1);
        out[k * size + cls(j ? "j" : g.includes(2) ? "u" : "n")] = j ? (g.includes(4) ? 0.54 : 0.5) : 0.2, out[k * size + NOT_A_LETTER] = 0.3;
      });
      return out;
    };
    const b = gather(p, a, two, look, PEN, SIZE);
    expect(b.matches[1].pieces).toEqual([1]);
    expect(b.left).toEqual([4]);
  });
  it("puts the dot back over a capital J, though the reader likes a J without one better", () => {
    const J = readText(["Ja"]), of = (dot: typeof stem) => gather(page([[60, 28, 5, 30, 0], dot]), found([match(0, "J", [1])], [2]), J, (groups) => {
      const n = CLASSES.length + 1, out = new Float32Array(groups.length * n);
      groups.forEach((g, k) => ((out[k * n + cls("J")] = g.length > 1 ? 0.25 : 0.95), (out[k * n + NOT_A_LETTER] = g.length > 1 ? 0.7 : 0.05)));
      return out;
    }, PEN, SIZE).matches[0].pieces;
    expect(of([61, 16, 5, 5, 0])).toEqual([1, 2]);
    // Beside it, or much larger than a dot, it is something else.
    expect(of([75, 16, 5, 5, 0])).toEqual([1]);
    expect(of([56, 8, 16, 14, 0])).toEqual([1]);
  });
  it("treats the first letter of the text like any other", () => {
    // A little gain is enough where no letter is missing next to it. Before the first letter there is none.
    const nn = readText(["nn"]), a = gather(page([[60, 28, 22, 28, 0], [100, 28, 22, 28, 0], [84, 50, 6, 6, 0]]), found([match(0, "n", [1]), match(1, "n", [2])], [3]), nn, (groups) => {
      const n = CLASSES.length + 1, out = new Float32Array(groups.length * n);
      groups.forEach((g, k) => ((out[k * n + cls("n")] = g.includes(1) && g.includes(3) ? 0.68 : 0.6), (out[k * n + NOT_A_LETTER] = 0.3)));
      return out;
    }, PEN, SIZE);
    expect(a.matches[0].pieces).toEqual([1, 3]);
  });
  it("gives a letter that stands alone all that is close to it, but shares nothing between two", () => {
    // An F whose lower bar was parted from it, in a hand the reader does not know: it likes the F better without.
    const half: Look = (groups) => {
      const n = CLASSES.length + 1, out = new Float32Array(groups.length * n);
      groups.forEach((g, k) => ((out[k * n + cls("F")] = g.length > 1 ? 0.4 : 0.8), (out[k * n + NOT_A_LETTER] = g.length > 1 ? 0.4 : 0.1)));
      return out;
    };
    const bar: typeof stem = [70, 45, 14, 5, 0], of = (words: string, ...more: (typeof stem)[]) => gather(page([[60, 28, 8, 28, 0], bar, ...more]), found([match(0, "F", [1]), ...more.map((_, i) => match(1, "F", [3 + i]))], [2]), readText([words]), half, PEN, SIZE).matches[0].pieces;
    expect(of("F")).toEqual([1, 2]);
    expect(of("F F", [92, 28, 8, 28, 0])).toEqual([1]);
    expect(of("FF")).toEqual([1]);
  });
});
