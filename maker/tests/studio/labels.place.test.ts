import { afterEach, expect, it, vi } from "vitest";
import { PDFDocument, PDFPage } from "pdf-lib";
import sharp from "sharp";
import { LABELS, labelsPdf } from "@/lib/labels";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
for (const paper of ["a4", "letter"] as const) it(`${paper}: all 14 labels lie on the page, two in a row`, async () => {
  const png = await sharp({ create: { width: 2, height: 2, channels: 4, background: "#123" } }).png().toBuffer(), wide = (t: string, s: number) => ({ width: t.length * s * 0.6, actualBoundingBoxLeft: 0, actualBoundingBoxRight: t.length * s * 0.6, actualBoundingBoxAscent: s * 0.8, actualBoundingBoxDescent: s * 0.2 });
  const g = { font: "", measureText(t: string) { return wide(t, parseFloat(this.font)); }, fillText() {} };
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0, getContext: () => g, toBlob: (d: (b: Blob) => void) => d(new Blob([new Uint8Array(png)])) }) });
  const at: { x: number; y: number }[] = [], real = PDFPage.prototype.drawImage;
  vi.spyOn(PDFPage.prototype, "drawImage").mockImplementation(function (this: PDFPage, i, o) { at.push({ x: o!.x!, y: o!.y! }); return real.call(this, i, o); });
  const pdf = await PDFDocument.load(await (await labelsPdf(Array.from({ length: 14 }, (_, i) => `L${i}`).join("\n"), "Hand", paper)).arrayBuffer()), { width, height } = pdf.getPage(0).getSize(), k = 72 / 25.4;
  expect(at).toHaveLength(14);
  expect(at.filter((q) => q.x < 0 || q.y < 0 || q.x + LABELS.width * k > width + 0.01 || q.y + LABELS.height * k > height + 0.01)).toEqual([]);
  expect(new Set(at.map((q) => q.x.toFixed(1))).size).toBe(2);
  expect(new Set(at.map((q) => q.y.toFixed(1))).size).toBe(7);
});
