import { expect, test } from "vitest";
import { readText, type Alignment, type Look } from "@/lib/photo/align";
import { CLASSES, NOT_A_LETTER } from "@/lib/photo/classes";
import type { Pieces } from "@/lib/photo/pieces";
import { heed } from "@/lib/photo/slips";

/** A row of letters, each one piece. `text` is what we think it says, `seen` what the reader sees, with how certain it is. */
const row = (text: string, seen: [string, number][]) => {
  const t = readText([text]), list = seen.map((_, i) => ({ id: i + 1, x0: i * 60, x1: i * 60 + 40, y0: 0, y1: 60, line: 0, size: 100, prev: 0, next: 0, mid: i * 60 + 20 })), p = { list, lines: 1 } as unknown as Pieces;
  const look: Look = (groups) => Float32Array.from(groups.flatMap(([i]) => { const [ch, sure] = seen[i - 1], out = Array(NOT_A_LETTER + 1).fill(0.0001); out[CLASSES.indexOf(ch as never)] = sure; return out; }));
  const a = { cost: 0, left: [], lines: [{ base: () => 60, xHeight: 40, sure: true }], matches: t.chars.map((c, at) => ({ at, ch: c.ch, pieces: [at + 1], line: 0, chance: seen[at][0] === c.ch ? seen[at][1] : 0.0001, whole: 1, place: 1, belief: 1 })) } as Alignment;
  return heed(p, a, t, look).matches.map((m) => `${m.ch}${m.pieces[0]}${m.odd ? "?" : ""}`).join(" ");
};
test("two letters of the alphabet that changed places change back", () => expect(row("E F G H", [["E", 0.9], ["G", 0.95], ["F", 0.95], ["H", 0.9]])).toBe("E1 G2 F3 H4"));
test("a wrong letter goes when there is a better writing of its character", () => expect(row("d o d", [["d", 0.9], ["o", 0.9], ["s", 0.95]])).toBe("d1 o2"));
test("an unusual letter stays, but the app asks", () => expect(row("C a t", [["l", 0.95], ["a", 0.9], ["t", 0.9]])).toBe("C1? a2 t3"));
test("nothing happens while the reader is not certain", () => expect(row("E F G", [["E", 0.9], ["G", 0.6], ["G", 0.6]])).toBe("E1 F2 G3"));
test("two neighbours that each look more like the other change places, and the app asks", () => expect(row("T U V W", [["T", 0.9], ["V", 0.6], ["U", 0.6], ["W", 0.9]])).toBe("T1 V2? U3? W4"));
