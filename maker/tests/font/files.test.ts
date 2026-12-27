import * as opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { compileFont } from "@/lib/font";
import { hardCases } from "@/tools/font/plain";

const cases = hardCases();
/** The sum that every font file must add up to, checksums included. */
const RIGHT_SUM = 0xb1b0afba, sum = (b: Buffer) => Array.from({ length: b.length / 4 }, (_, i) => b.readUInt32BE(4 * i)).reduce((n, v) => (n + v) >>> 0, 0);

describe("hard cases", () => {
  it.each(Object.keys(cases))("%s gives fonts that another program can read, with every glyph in place", async (name) => {
    for (const format of ["ttf", "otf"] as const) {
      const file = await compileFont(cases[name], format), font = opentype.parse(file.buffer);
      expect(sum(Buffer.from(file))).toBe(RIGHT_SUM);
      expect(font.glyphs.length).toBe(cases[name].glyphs.length);
      for (const g of cases[name].glyphs) for (const c of g.codes.slice(0, 1)) expect(font.charToGlyph(String.fromCodePoint(c)).advanceWidth).toBe(g.advance);
    }
  });
});
