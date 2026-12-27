import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { LABEL_CAPACITY, LABELS, fitLabel, labelGeometry, labelLines, labelPages, labelsPdf, type LabelPaper } from "@/lib/labels";

const metrics = (text: string, size: number) => ({ width: text.length * size * .6, actualBoundingBoxLeft: size * .05,
  actualBoundingBoxRight: text.length * size * .6, actualBoundingBoxAscent: size * .8, actualBoundingBoxDescent: size * .2 });

describe("cut-apart label layout", () => {
  it("preserves words while treating blank lines and imported line endings consistently", () => {
    expect(labelLines("  Strawberry jam  \r\n\r\n  For Jo\u2028Zoe\u0308\n")).toEqual(["Strawberry jam", "For Jo", "Zoë"]);
  });
  it("counts zero, one, a full page and the first overflow", () => {
    expect([0, 1, 14, 15, 28, 29].map(labelPages)).toEqual([0, 1, 1, 2, 2, 3]);
    expect(LABEL_CAPACITY).toBe(14);
  });
  for (const paper of ["a4", "letter"] as LabelPaper[]) it(`${paper} keeps the same physical labels centered inside the sheet`, () => {
    const g = labelGeometry(paper);
    expect(g.left).toBeGreaterThan(10); expect(g.top).toBeGreaterThan(10);
    expect(g.left * 2 + LABELS.width * 2).toBeCloseTo(g.width, 8);
    expect(g.top * 2 + LABELS.height * 7).toBeCloseTo(g.height, 8);
  });
  it("fits the complete line and refuses an unreadably small or invalid measurement", () => {
    expect(fitLabel("Thank you", metrics)).not.toBeNull();
    expect(fitLabel("W".repeat(200), metrics)).toBeNull();
    expect(fitLabel("Hello", (text, size) => ({ ...metrics(text, size), width: Infinity }))).toBeNull();
    const fit = fitLabel("Thank you", metrics)!;
    expect(fit.size).toBeGreaterThanOrEqual(10 * LABELS.dpi / 72);
  });
});

describe("local label PDF", () => {
  let png: Buffer;
  beforeAll(async () => { png = await sharp({ create: { width: 2, height: 2, channels: 4, background: { r: 30, g: 20, b: 40, alpha: .7 } } }).png().toBuffer(); });
  afterEach(() => vi.unstubAllGlobals());
  function canvas() {
    const words: string[] = [], sizes: [number, number][] = [];
    const context = { font: "", fillStyle: "", textBaseline: "", textAlign: "", measureText(text: string) { return metrics(text, parseFloat(this.font)); }, fillText(text: string) { words.push(text); } };
    const c = { width: 0, height: 0, getContext: () => context, toBlob(done: (blob: Blob) => void) { sizes.push([this.width, this.height]); done(new Blob([new Uint8Array(png).buffer], { type: "image/png" })); } };
    vi.stubGlobal("document", { createElement: () => c });
    return { words, sizes, c };
  }
  for (const paper of ["a4", "letter"] as LabelPaper[]) it(`${paper} preserves every requested label and creates the overflow page`, async () => {
    const { words, sizes, c } = canvas(), lines = Array.from({ length: 15 }, (_, i) => `Label ${i + 1}`);
    const file = await labelsPdf(lines.join("\n\n"), "Own handwriting", paper);
    expect(file.type).toBe("application/pdf"); expect(file.name).toBe(`handwriting-labels-${paper}.pdf`);
    const pdf = await PDFDocument.load(await file.arrayBuffer()), sheet = labelGeometry(paper);
    expect(pdf.getPageCount()).toBe(2); expect(words).toEqual(lines);
    for (const page of pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(sheet.width * 72 / 25.4);
      expect(page.getHeight()).toBeCloseTo(sheet.height * 72 / 25.4);
    }
    expect(sizes).toEqual(Array.from({ length: 15 }, () => [1063, 413]));
    expect(c.width).toBe(0); expect(c.height).toBe(0);
  });
  it("refuses an empty sheet, a missing font and a long label before rendering any words", async () => {
    const { words } = canvas();
    await expect(labelsPdf("\n ", "Hand", "a4")).rejects.toThrow("at least one");
    await expect(labelsPdf("Jam", "", "a4")).rejects.toThrow("loading");
    await expect(labelsPdf(`Jam\n${"W".repeat(200)}`, "Hand", "a4")).rejects.toThrow("Label 2");
    expect(words).toEqual([]);
  });
});
