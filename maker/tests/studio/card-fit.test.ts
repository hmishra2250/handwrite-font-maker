import { describe, expect, it } from "vitest";
import { cardGeometry, fitText, MIN_SIZE, normalMessage, type Box, type Measurer } from "@/lib/cards/fit";
import type { Design, Shape } from "@/lib/cards/options";

const measure: Measurer = (text, size) => ({ width: [...text].length * size * .55, left: text ? size * .08 : 0, right: text ? [...text].length * size * .55 + size * .05 : 0, ascent: text ? size * .85 : 0, descent: text ? size * .25 : 0 });
const box: Box = { x: 100, y: 200, w: 800, h: 700 };
const designs: Design[] = ["garden", "note", "photo", "cake", "sunrise", "lemons", "fireworks", "recipe"];

function expectInside(ink: Box, area: Box) {
  expect(ink.x).toBeGreaterThanOrEqual(area.x);
  expect(ink.y).toBeGreaterThanOrEqual(area.y);
  expect(ink.x + ink.w).toBeLessThanOrEqual(area.x + area.w + .00001);
  expect(ink.y + ink.h).toBeLessThanOrEqual(area.y + area.h + .00001);
}

describe("card text fitting", () => {
  it("normalises line endings and accents, and removes only outer whitespace", () => {
    expect(normalMessage("  Zoe\u0308,\r\n\r\n café at six?  ")).toBe("Zoë,\n\n café at six?");
  });
  it("preserves deliberate blank lines and every word", () => {
    const result = fitText("Zoë,\n\nthank you for the cake", box, 128, "center", measure)!;
    expect(result).not.toBeNull();
    expect(result.lines[0].text).toBe("Zoë,");
    expect(result.lines[1].text).toBe("");
    expect(result.lines.map((l) => l.text).join(" ").replace(/\s+/g, " ").trim()).toBe("Zoë, thank you for the cake");
    result.lines.forEach((l) => expectInside(l.ink, box));
  });
  it("rejects an unbroken name that is wider than the card at the readable floor", () => {
    expect(fitText("W".repeat(80), box, 128, "center", measure)).toBeNull();
  });
  it("does not fit by shrinking below 54 units or dropping a paragraph", () => {
    expect(fitText(Array.from({ length: 80 }, () => "Hello").join("\n"), box, 128, "left", measure)).toBeNull();
    expect(fitText("Hello", box, MIN_SIZE - 1, "left", measure)).toBeNull();
  });
  it("accounts for overhanging ink and large accents with natural line spacing", () => {
    const tall: Measurer = (s, n) => ({ width: s.length * n * .5, left: n * .25, right: s.length * n * .5 + n * .2, ascent: n * 1.4, descent: n * .6 });
    const result = fitText("Äg\nÄg\nÄg", box, 128, "left", tall)!;
    expect(result).not.toBeNull();
    result.lines.forEach((l) => expectInside(l.ink, box));
    expect(result.lines[0].ink.y + result.lines[0].ink.h).toBeLessThan(result.lines[1].ink.y);
  });
  it("retains larger sizes when there is room and returns a clean empty layout", () => {
    const result = fitText("Hi", box, 128, "center", measure)!;
    expect(result.size).toBe(128);
    expect(fitText(" \n ", box, 128, "left", measure)?.lines).toEqual([]);
  });
  it("rejects invalid measurement geometry", () => {
    expect(fitText("Hello", { ...box, h: 0 }, 128, "left", measure)).toBeNull();
    expect(fitText("Hello", box, 128, "left", () => ({ width: Infinity, left: 0, right: 0, ascent: 1, descent: 1 }))).toBeNull();
  });
});

describe("every design and image size", () => {
  for (const shape of ["post", "story"] as Shape[]) for (const design of designs) for (const credit of [false, true]) {
    it(`${design} ${shape} ${credit ? "with credit" : "clean"} keeps the ink safe`, () => {
      const geo = cardGeometry(design, shape, credit), end = shape === "story" ? 200 : 90;
      expect(geo.box.x).toBeGreaterThanOrEqual(72);
      expect(geo.box.y).toBeGreaterThanOrEqual(end);
      expect(geo.box.x + geo.box.w).toBeLessThanOrEqual(1008);
      expect(geo.box.y + geo.box.h).toBeLessThanOrEqual(geo.height - end);
      expect(geo.box.w).toBeGreaterThan(0); expect(geo.box.h).toBeGreaterThan(0);
      const fit = fitText("Zoë,\nthank you!", geo.box, geo.maxSize, geo.align, measure)!;
      expect(fit).not.toBeNull(); expect(fit.size).toBeGreaterThanOrEqual(MIN_SIZE);
      fit.lines.forEach((l) => expectInside(l.ink, geo.box));
      if (geo.credit) {
        expect(geo.credit.y).toBeGreaterThanOrEqual(geo.artHeight);
        expect(geo.box.y + geo.box.h).toBeLessThan(geo.credit.y);
        expect(geo.credit.y + geo.credit.h).toBeLessThanOrEqual(geo.height - (shape === "story" ? 200 : 0));
      }
    });
  }
});
