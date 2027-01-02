import { PDFDocument } from "pdf-lib";
import { expect, test } from "vitest";
import { layoutSheet, sheetPdf, sheetSvg, type SheetSet } from "@/lib/sheet";
import { charColumns, headColumns, packChars, readChars, readHead } from "@/lib/sheet/code";
import { sheetShapes } from "@/lib/sheet/draw";
import { AREA } from "@/lib/sheet/layout";

/** The same mistakes every time: a small random number generator. */
let seed = 7;
const random = (below: number) => ((seed = (seed * 16807) % 2147483647) >> 3) % below;
/** Smudges some columns of the printed code, each in a different place. */
const smudged = (columns: number[], count: number) => {
  const out = columns.slice(), at = new Set<number>();
  while (at.size < count) at.add(random(columns.length));
  for (const i of at) out[i] ^= 1 + random(255);
  return out;
};

test("a smudged code is read correctly or not at all", () => {
  for (let i = 0; i < 300; i++) {
    const head = { set: (["basic", "western", "custom"] as SheetSet[])[i % 3], page: 1 + (i % 4), pages: 4, size: i % 200 };
    expect(readHead(smudged(headColumns(head), i % 4))).toEqual(head);
    expect([null, JSON.stringify(head)]).toContain(((h) => h && JSON.stringify(h))(readHead(smudged(headColumns(head), 4 + (i % 7)))));
  }
  const chars = [..."₹őűğşıİłŁčαβγжअ漢♥☺\u{1F600}"], bytes = packChars(chars);
  for (let i = 0; i < 50; i++) expect(readChars(smudged(charColumns(bytes), i % 8), bytes.length)).toEqual(chars);
});

test("every character gets a cell on the page", () => {
  const [basic] = layoutSheet("basic"), printed = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i));
  expect(printed.filter((c) => !basic.cells.some((cell) => cell.ch === c))).toEqual([]);
  // Small letters twice, everything else once.
  expect(basic.cells).toHaveLength(94 + 26);
  const own = layoutSheet("custom", "ab a\n b\té e\u0301 ₹"), many = layoutSheet("custom", Array.from({ length: 400 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join(""));
  expect(own.map((p) => p.cells.map((c) => c.ch).join(""))).toEqual(["abé₹"]);
  expect(many.flatMap((p) => p.cells)).toHaveLength(400);
  for (const { cells } of [basic, ...own, ...many, ...layoutSheet("western")]) for (const c of cells) expect(c.x >= 0 && c.x + c.w <= AREA.w + 0.01 && c.y + 24 <= 247).toBe(true);
});

test("the PDF opens with the right pages in the right size", async () => {
  for (const [paper, w, h] of [["a4", 595, 842], ["letter", 612, 792]] as const) {
    const pdf = await PDFDocument.load(sheetPdf(layoutSheet("western"), paper));
    expect(pdf.getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())])).toEqual([[w, h], [w, h]]);
  }
});

test("the PDF draws every box and mark in its true size, where it was laid out", () => {
  const [page] = layoutSheet("basic");
  for (const [paper, w, h] of [["a4", 210, 297], ["letter", 215.9, 279.4]] as const) {
    const file = Buffer.from(sheetPdf([page], paper)).toString("latin1"), body = /stream\n([\s\S]*?)endstream/.exec(file)![1], [sx, , , sy, x, y] = body.split(" cm")[0].split(" ").map(Number);
    // Millimetres, with y down. The area with the cells is in the middle of the paper.
    expect([sx, sy]).toEqual([2.8346, -2.8346]);
    expect(x / sx).toBeCloseTo((w - AREA.w) / 2, 1);
    expect(y / sx).toBeGreaterThan(h - 30);
    const shapes = sheetShapes(page);
    expect(body.match(/^f$/gm)).toHaveLength(shapes.filter((s) => "d" in s).length);
    expect(body.match(/ Tj ET$/gm)).toHaveLength(shapes.filter((s) => !("d" in s)).length);
  }
});

test("characters cannot break the SVG", () => {
  const svg = sheetSvg(layoutSheet("custom", "<&>\"'")[0]);
  expect(svg).toContain("&#60;");
  expect(svg).not.toMatch(/<text[^>]*><</);
});
