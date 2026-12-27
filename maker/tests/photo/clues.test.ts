import { describe, expect, it } from "vitest";
import { readText, type Alignment, type Match } from "@/lib/photo/align";
import type { Pieces } from "@/lib/photo/pieces";
import { cluesOf } from "@/lib/photo/sure";

const GONE = 6, NEAR = 5;
describe("what the app knows about a letter's neighbours", () => {
  /** Letters 40 apart, each a piece of its own: which letter of the text it is, its row, and how well it reads. */
  const clues = (lines: string[], letters: [at: number, line: number, chance?: number][]) => {
    const text = readText(lines), list = letters.map(([, line], i) => ({ id: i + 1, line, x0: 40 * i, y0: 100 * line, x1: 40 * i + 20, y1: 100 * line + 28, size: 200, mid: 40 * i + 10, prev: 0, next: 0 }));
    const matches = letters.map(([at, line, chance = 0.9], i): Match => ({ at, ch: text.chars[at].ch, pieces: [i + 1], line, chance, whole: 0.9, place: 0.9, belief: 0.9, clear: 0.99 }));
    const p: Pieces = { map: new Int32Array(0), w: 0, h: 0, list, lines: 2, lean: 0, middles: [] }, a: Alignment = { matches, left: [], cost: 0, lines: [] }, of = cluesOf(p, a, text, 5, 46);
    return matches.map((m) => of(m, []));
  };
  it("counts those that were not found, but not beyond the end of a line", () => {
    expect(clues(["abc", "de"], [[0, 0], [2, 0], [3, 1], [4, 1]]).map((c) => c[GONE])).toEqual([1, 1, 0, 0]);
  });
  it("asks the neighbour in the same row when a line was written twice", () => {
    const [first, , second] = clues(["ab"], [[0, 0], [1, 0, 0.9], [0, 1], [1, 1, 0.1]]);
    expect(first[NEAR]).toBeGreaterThan(second[NEAR]);
  });
});
