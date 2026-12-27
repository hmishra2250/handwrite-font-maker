import { describe, expect, it } from "vitest";
import { readText, type Alignment, type Match } from "@/lib/photo/align";
import type { Frame } from "@/lib/photo/frame";
import type { Piece, Pieces } from "@/lib/photo/pieces";
import { map8, mapF } from "@/lib/photo/raster";
import { trace } from "@/lib/photo/trace";

/** Traces the letters of a text whose shapes are given as boxes, all of them read with full certainty. */
function flagsOf(chars: string, boxes: [number, number, number, number][][]) {
  const w = 400, h = 160, on = map8(w, h), ink = mapF(w, h), edge = mapF(w, h), map = new Int32Array(w * h), list: Piece[] = [], pieces: number[][] = [];
  edge.d.fill(0.4);
  for (const letter of boxes) {
    pieces.push(letter.map(([x, y, bw, bh]) => {
      const id = list.length + 1;
      for (let v = y; v < y + bh; v++) for (let u = x; u < x + bw; u++) (map[v * w + u] = id), (on.d[v * w + u] = 1), (ink.d[v * w + u] = 0.8);
      list.push({ id, line: 0, x0: x, y0: y, x1: x + bw - 1, y1: y + bh - 1, size: bw * bh, mid: x + bw / 2, prev: 0, next: 0 });
      return id;
    }));
  }
  const p: Pieces = { map, w, h, list, lines: 1, lean: 0, middles: [() => 80] }, text = readText([chars]);
  const matches = [...chars].map((ch, at): Match => ({ at, ch, pieces: pieces[at], line: 0, chance: 0.999, whole: 0.999, place: 0.999, belief: 0.999, clear: 0.999 }));
  const frame: Frame = { on, ink, edge, pen: 5, pen0: 5, full: 0.8, size: 46, noise: 0.01, toPhoto: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, a: Alignment = { matches, left: [], cost: 0, lines: [{ base: () => 100, xHeight: 28, sure: true }] };
  return trace(frame, p, a, text, "p1").letters.map((l) => [l.ch, (l.flags ?? []).includes("unsure")]);
}
const stem = (x: number): [number, number, number, number] => [x, 72, 6, 28], dot = (x: number): [number, number, number, number] => [x, 56, 6, 6];

describe("a letter that needs a dot", () => {
  it("is asked about when the photo shows none, however sure the reader is", () => {
    expect(flagsOf("il", [[stem(60)], [[120, 50, 6, 50]]])).toEqual([["i", true], ["l", false]]);
  });
  it("is fine with its dot", () => {
    expect(flagsOf("il", [[stem(60), dot(60)], [[120, 50, 6, 50]]])).toEqual([["i", false], ["l", false]]);
  });
});
