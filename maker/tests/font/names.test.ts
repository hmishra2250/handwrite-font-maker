import * as opentype from "opentype.js";
import { describe, expect, it } from "vitest";
import { compileFont, familyName } from "@/lib/font";
import { fontNames, freeName } from "@/lib/font/names";
import { font, letter } from "@/tools/font/plain";

const BOLD = 1 << 5, REGULAR = 1 << 6;
async function read(family: string, style: "Light" | "Regular" | "Bold" = "Regular") {
  const { names, tables } = opentype.parse((await compileFont(font(family, [letter("a")], { style, weight: ({ Light: 300, Regular: 400, Bold: 700 } as const)[style] }), "ttf")).buffer), n = names.windows;
  return { family: n.fontFamily.en, style: n.fontSubfamily.en, full: n.fullName.en, postScript: n.postScriptName.en as string, group: n.preferredFamily?.en, inGroup: n.preferredSubfamily?.en, weight: tables.os2.usWeightClass, bits: tables.os2.fsSelection & (BOLD | REGULAR), embedding: tables.os2.fsType };
}

describe("names", () => {
  it("links Regular and Bold as one family and gives Light its own, which newer programs group again", async () => {
    expect(await read("Ann")).toEqual({ family: "Ann", style: "Regular", full: "Ann", postScript: "Ann-Regular", group: undefined, inGroup: undefined, weight: 400, bits: REGULAR, embedding: 0 });
    expect(await read("Ann", "Bold")).toEqual({ family: "Ann", style: "Bold", full: "Ann Bold", postScript: "Ann-Bold", group: undefined, inGroup: undefined, weight: 700, bits: BOLD, embedding: 0 });
    expect(await read("Ann", "Light")).toEqual({ family: "Ann Light", style: "Regular", full: "Ann Light", postScript: "Ann-Light", group: "Ann", inGroup: "Light", weight: 300, bits: REGULAR, embedding: 0 });
  });

  it.each(["मेरी लिखावट", "Мой почерк", "我的字", "José’s Schrift", "Ångström"])("keeps %s as it is, with a plain name for phones and printers", async (name) => {
    const { family, postScript } = await read(name);
    expect(family).toBe(name);
    expect(postScript).toMatch(/^[A-Za-z0-9]{1,55}-Regular$/);
  });

  it("tells two fonts apart whose names have no plain letters", async () => {
    expect((await read("我的字")).postScript).not.toBe((await read("你的字")).postScript);
  });

  it("tells names apart that differ only by an accent or an apostrophe", async () => {
    expect((await read("Zoë")).postScript).not.toBe((await read("Zoe")).postScript);
    expect((await read("Mia's hand")).postScript).not.toBe((await read("Mias hand")).postScript);
  });

  it("numbers a taken name so that the number survives the longest name", () => {
    expect(freeName("Ann", ["Bea"])).toBe("Ann");
    expect(freeName("Ann", ["ann", "Ann 2"])).toBe("Ann 3");
    // Programs see the same name for both, because emoji go and long names are cut.
    expect(freeName("Ann 🙂", ["Ann"])).toBe("Ann 2");
    const long = "My grandmother's old letters 1950", next = freeName(long, [long]);
    expect(familyName(next)).toBe(next);
    expect(fontNames({ family: next, style: "Light" }).family).not.toBe(fontNames({ family: long, style: "Light" }).family);
    expect(next).toMatch(/ 2$/);
  });

  it("gives two fonts that a computer would take for the same one different names", () => {
    for (const [wanted, taken] of [["My Font", "MyFont"], ["my font", "My Font"], ["My Font", "My  Font"]]) {
      const next = freeName(wanted, [taken]);
      expect(fontNames({ family: next, style: "Regular" }).postScript.toLowerCase(), `${wanted} / ${taken}`).not.toBe(fontNames({ family: taken, style: "Regular" }).postScript.toLowerCase());
    }
    expect(freeName("My Font", ["Another"])).toBe("My Font");
  });

  it("makes any name safe, and no longer than Windows can show", () => {
    expect(familyName("The Extraordinarily Long Handwriting Of Somebody")).toBe("The Extraordinarily Long");
    expect(familyName("  .Mum's  🙂 <b>notes</b>/\\ ")).toBe("Mum's b notes b");
    for (const empty of ["", "   ", "🙂", "..."]) expect(familyName(empty)).toBe("My Handwriting");
    expect(familyName("म".repeat(50)).length).toBeLessThanOrEqual(31);
  });

  it("leaves nothing invisible behind when an emoji goes, and keeps the joiners that letters need", () => {
    expect(familyName("Mum ❤️ Dad")).toBe("Mum Dad");
    expect(familyName("Mum❤️Dad")).toBe("Mum Dad");
    expect(familyName("The 👨‍👩‍👧 Smiths 👍🏽")).toBe("The Smiths");
    expect(familyName("1️⃣st try ℹ️")).toBe("1st try ℹ");
    for (const only of ["❤️", "👨‍👩‍👧", "👍🏽", "❤️ 👩🏽‍🎨 🏳️‍🌈"]) expect(familyName(only)).toBe("My Handwriting");
    for (const name of ["ශ්‍රී ලංකා", "می‌خواهم", "क्‍ष"]) expect(familyName(name)).toBe(name);
  });
});
