import * as opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { compileFont } from "@/lib/font";
import { font, letter } from "@/tools/font/plain";

type Coverage = { format: 1; glyphs: number[] } | { format: 2; ranges: { start: number; end: number; index: number }[] };
type Rule = { backtrack: number[]; lookupRecords: { lookupListIndex: number }[] };
const place = (c: Coverage, id: number) => (c.format === 1 ? c.glyphs.indexOf(id) : c.ranges.reduce((at, r) => (id >= r.start && id <= r.end ? r.index + id - r.start : at), -1));

/** e has two writings, l has three, the others one. */
const file = await compileFont(font("Rules", [letter(" "), letter(","), letter("e"), letter("e", 1), letter("f"), letter("i"), letter("l"), letter("l", 1), letter("l", 2), letter("o"), letter("T"), { ...letter("i", 1), name: "f_i" }], {
  alternates: { e: ["e.alt1"], l: ["l.alt1", "l.alt2"] },
  kerning: [{ left: "T", right: "o", by: -90 }, { left: "T", right: "e", by: -70 }, { left: "T", right: "e.alt1", by: -65 }, { left: "e", right: "nobody", by: 9 }],
  ligatures: [{ from: ["f", "i"], to: "f_i" }],
}), "ttf");
const read = opentype.parse(file.buffer), named = (name: string): number => read.nameToGlyphIndex(name);

/** Text with the rules for taking turns, as opentype.js reads them from the file: for every letter, the first rule that fits what stands before it. */
function written(text: string): string {
  const { features, lookups } = read.tables.gsub, turns = lookups[features.find((f: { tag: string }) => f.tag === "calt").feature.lookupListIndexes[0]];
  const ids: number[] = [...text].map((c) => read.charToGlyphIndex(c)), kind = (classes: unknown, id: number): number => read.substitution.getGlyphClass(classes, id);
  ids.forEach((id, i) => {
    for (const { coverage, inputClassDef, backtrackClassDef, chainClassSet } of turns.subtables) {
      if (place(coverage, id) < 0) continue;
      const rule = (chainClassSet[kind(inputClassDef, id)] as Rule[]).find((r) => r.backtrack.every((k, n) => i > n && kind(backtrackClassDef, ids[i - 1 - n]) === k));
      if (!rule) continue;
      const swap = lookups[rule.lookupRecords[0].lookupListIndex].subtables[0];
      ids[i] = swap.substitute[place(swap.coverage, id)];
      break;
    }
  });
  return ids.map((id) => read.glyphs.get(id).name.replace("space", "_").replace("uni002C", ",")).join(" ");
}

describe("rules in the font", () => {
  it("lets the writings of a letter take turns, also over spaces, punctuation and other letters", () => {
    expect(written("eee")).toBe("e e.alt1 e");
    expect(written("lllll")).toBe("l l.alt1 l.alt2 l l.alt1");
    expect(written("Tell fell")).toBe("T e l l.alt1 _ f e.alt1 l.alt2 l");
    expect(written("e, e, e")).toBe("e , _ e.alt1 , _ e");
    expect(written("oooo")).toBe("o o o o");
  });

  it("never writes a letter the way it was written just before, whatever the text", () => {
    let seed = 7;
    const text = Array.from({ length: 400 }, () => "eelloiT, "[(seed = (seed * 1103515245 + 12345) % 2147483648) % 9]).join(""), shown = written(text).split(" ");
    shown.forEach((name, i) => {
      const last = shown.slice(Math.max(0, i - 12), i).filter((n) => n[0] === name[0]).at(-1);
      if ("el".includes(name[0])) expect(name).not.toBe(last);
    });
  });

  it("offers the other writings by hand as well", () => {
    expect(read.substitution.getSingle("ss01")).toEqual([{ sub: named("e"), by: named("e.alt1") }, { sub: named("l"), by: named("l.alt1") }]);
    expect(read.substitution.getSingle("ss02")).toEqual([{ sub: named("l"), by: named("l.alt2") }]);
    expect(read.substitution.getAlternates("salt")).toEqual([{ sub: named("e"), by: [named("e.alt1")] }, { sub: named("l"), by: [named("l.alt1"), named("l.alt2")] }]);
  });

  it("kerns pairs in new programs and in old ones, and skips pairs with a missing letter", () => {
    const kern = (left: string, right: string): number => read.getKerningValue(read.glyphs.get(named(left)), read.glyphs.get(named(right)));
    expect([kern("T", "o"), kern("T", "e"), kern("T", "e.alt1"), kern("o", "T")]).toEqual([-90, -70, -65, 0]);
    expect(read.kerningPairs).toEqual({ [`${named("T")},${named("o")}`]: -90, [`${named("T")},${named("e")}`]: -70 });
  });

  it("takes the dot off an i when an accent is typed after it, whatever the glyphs are called", async () => {
    const accent = { ...letter("\u0301"), anchor: { top: [200, 480] as [number, number] } }, spec = font("Dots", [letter("i"), letter("ı"), letter("e"), accent]);
    const { gsub } = opentype.parse((await compileFont(spec, "ttf")).buffer).tables, [swap, rule] = gsub.lookups.map((l: { subtables: unknown[] }) => l.subtables[0]);
    expect([swap.coverage.glyphs, swap.substitute]).toEqual([[1], [2]]);
    expect([rule.inputCoverage[0].glyphs, rule.lookaheadCoverage[0].glyphs]).toEqual([[1], [4]]);
  });

  it("joins letters that the person writes as one", () => {
    expect(read.stringToGlyphs("fie").map((g: { name: string }) => g.name)).toEqual(["f_i", "e"]);
  });
});
