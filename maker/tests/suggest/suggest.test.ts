import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { strokesToInk } from "@/lib/pen";
import { area, bounds, median, penWidth } from "@/lib/pen/geom";
import { loadStyles, suggestLetters } from "@/lib/suggest";
import type { Letter, Vec } from "@/lib/types";

const styles = loadStyles(new Uint8Array(readFileSync("public/styles.bin")).buffer);
const LOWER = "abcdefghijklmnopqrstuvwxyz", WANTED = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,?!"];

type Hand = { lean?: number; wide?: number; pen?: number; size?: number; up?: number; bend?: number; bars?: boolean; loops?: boolean };
/** Somebody who wrote only small letters, as they come out of a photo: ink standing on the line, no pen strokes. */
function person({ lean = 0, wide = 1, pen = 60, size = 1, up = 0, bend = 0, bars = false, loops = false }: Hand = {}, chars = LOWER): Letter[] {
  return [...chars].map((ch, n) => {
    const way = styles.ways.get(ch)!.find((w) => w.habit === (ch === "z" ? bars : "gjy".includes(ch) && loops))!, strokes: Vec[][] = [];
    way.stroke.forEach((k, i) => {
      const [x, y] = [way.at[2 * i], way.at[2 * i + 1]];
      (strokes[k] ??= []).push([(x * wide + y * lean + bend * Math.sin(y / 90 + n * 2)) * size, (y + bend * Math.sin(x / 90 + n * 3)) * size + up]);
    });
    return { id: ch, ch, source: "photo", sure: 1, ink: strokesToInk(strokes, pen).ink };
  });
}
const suggest = (hand: Hand, ch: string) => suggestLetters(person(hand), [ch], styles)[0];
const box = (l: Letter) => bounds(l.ink), top = (l: Letter) => box(l).y + box(l).h;
/** How far the left stem of an H leans: sideways per unit up. */
const leanOf = (l: Letter) => {
  const stem = l.strokes![0], high = stem.reduce((a, b) => (b[1] > a[1] ? b : a)), low = stem.reduce((a, b) => (b[1] < a[1] ? b : a));
  return (high[0] - low[0]) / (high[1] - low[1]);
};

describe("suggested letters", () => {
  const made = suggestLetters(person(), WANTED, styles);

  it("fills in every capital, digit and mark once, marked as suggested and ready for the font", () => {
    expect(made.map((l) => l.ch)).toEqual(WANTED);
    expect(new Set(made.map((l) => l.id)).size).toBe(WANTED.length);
    for (const l of made) {
      expect(l.source).toBe("suggested");
      expect(box(l).x).toBeCloseTo(0, 1);
      expect(l.sure).toBeGreaterThan(0);
      expect(l.sure).toBeLessThan(1);
    }
  });

  it("gives the same letters for the same input", () => {
    expect(suggestLetters(person(), WANTED, styles)).toEqual(made);
  });

  it("uses the person's own pen", () => {
    for (const pen of [35, 80]) expect(penWidth(suggest({ pen }, "H").ink) / pen).toBeCloseTo(penWidth(person({ pen }, "h")[0].ink) / pen, 1);
  });

  it("leans and widens the way the person does", () => {
    expect(leanOf(suggest({ lean: 0.3 }, "H")) - leanOf(suggest({}, "H"))).toBeGreaterThan(0.2);
    expect(box(suggest({ wide: 0.75 }, "O")).w).toBeLessThan(0.88 * box(suggest({}, "O")).w);
    expect(box(suggest({ wide: 1.3 }, "O")).w).toBeGreaterThan(1.12 * box(suggest({}, "O")).w);
  });

  it("stands capitals on the person's own line, higher than their small letters", () => {
    for (const hand of [{}, { size: 0.8 }, { size: 1.2, up: 40 }]) {
      const x = person(hand, "x")[0], H = suggest(hand, "H");
      expect(Math.abs(box(H).y - box(x).y)).toBeLessThan(25);
      expect(top(H) - box(x).y).toBeGreaterThan(1.25 * box(x).h);
    }
  });

  it("makes letters as large as the person's own, whichever ones it knows", () => {
    // Nobody's letters lie exactly on the usual ones, and what does not fit is easily measured too small.
    const UPPER = LOWER.toUpperCase(), chars = [...LOWER, ...UPPER, ..."0123456789"], own = new Map(person({ bend: 40 }, chars.join("")).map((l) => [l.ch, l]));
    for (const shown of [LOWER, UPPER, chars.filter((_, i) => i % 2).join("")]) {
      const all = suggestLetters([...shown].map((ch) => own.get(ch)!), chars.filter((ch) => !shown.includes(ch)), styles);
      const off = (side: "w" | "h") => median(all.map((l) => box(l)[side] / box(own.get(l.ch)!)[side])) - 1;
      // From small letters alone, capitals are made a little higher than in the data, where people wrote them in boxes.
      if (shown === LOWER) { expect(off("h")).toBeGreaterThan(0); expect(off("h")).toBeLessThan(0.15); continue; }
      for (const side of ["w", "h"] as const) expect(Math.abs(off(side))).toBeLessThan(0.04);
    }
  });

  it("puts a bar through Z and 7 only for people who put one through z", () => {
    for (const bars of [true, false]) for (const ch of "Z7") expect(suggest({ bars }, ch).strokes!.length > 1).toBe(bars);
  });

  it("gives y a loop only for people who loop g and j", () => {
    for (const loops of [true, false]) {
      const known = person({ loops }, LOWER.replace("y", "")), y = suggestLetters(known, ["y"], styles)[0];
      expect(y.ink.some((ring) => area(ring) < 0 && bounds([ring]).y < 0)).toBe(loops);
    }
  });

  it("is not thrown off by a letter that was read wrongly", () => {
    const letters = person(), wrong = letters.map((l) => (l.ch === "o" ? { ...l, ink: letters.find((k) => k.ch === "k")!.ink } : l)), H = suggestLetters(wrong, ["H"], styles)[0], right = made.find((l) => l.ch === "H")!;
    expect(Math.abs(box(H).w / box(right).w - 1)).toBeLessThan(0.06);
    expect(Math.abs(box(H).h / box(right).h - 1)).toBeLessThan(0.06);
  });

  it("keeps to the usual shapes when hardly anything was read right", () => {
    const letters = person(), wrong = letters.map((l, i): Letter => ({ ...l, ink: letters[(i + 7) % 26].ink, sure: 0.3, flags: ["unsure"] })), H = suggestLetters(wrong, ["H"], styles)[0], right = made.find((l) => l.ch === "H")!;
    expect(Math.abs(Math.log2((box(H).w * box(right).h) / (box(right).w * box(H).h)))).toBeLessThan(0.2);
    expect(Math.abs(leanOf(H) - leanOf(right))).toBeLessThan(0.07);
  });

  it("manages with a single word and with capitals only", () => {
    expect(suggestLetters(person({}, "hello"), WANTED, styles)).toHaveLength(WANTED.length);
    expect(suggestLetters(person({}, "ABCDEFG"), [...LOWER], styles)).toHaveLength(26);
  });

  it("has nothing to say when there is nothing to go by", () => {
    expect(suggestLetters([], WANTED, styles)).toEqual([]);
    expect(suggestLetters(made, WANTED, styles)).toEqual([]);
    expect(suggestLetters(person(), ["ж"], styles)).toEqual([]);
  });
});
