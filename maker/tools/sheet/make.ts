// Writes the sheet as PDF and SVG, to look at and for make_photos.py: node tools/run.mjs tools/sheet/make.ts OUT_FOLDER [characters of your own]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import opentype from "opentype.js";
import { AREA, layoutSheet, ROW, type Paper } from "@/lib/sheet/layout";
import { sheetPdf } from "@/lib/sheet/pdf";
import { sheetSvg } from "@/lib/sheet/svg";
import type { Ring } from "@/lib/types";

/** Stands in for the browser's own fonts, which draw the rarer labels in the app. */
const file = readFileSync("/System/Library/Fonts/Supplemental/Arial Unicode.ttf"), font = opentype.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
export function drawn(ch: string): Ring[] | undefined {
  if (!font.charToGlyphIndex(ch)) return;
  const rings: Ring[] = [];
  let x = 0, y = 0;
  for (const c of font.getPath(ch, 0, 0, 1).commands) {
    if (c.type === "M") rings.push([[c.x, -c.y]]);
    else if (c.type === "L") rings.at(-1)!.push([c.x, -c.y]);
    else if (c.type === "Q") for (let t = 0.25; t <= 1; t += 0.25) rings.at(-1)!.push([(1 - t) ** 2 * x + 2 * t * (1 - t) * c.x1 + t * t * c.x, -((1 - t) ** 2 * y + 2 * t * (1 - t) * c.y1 + t * t * c.y)]);
    if (c.type !== "Z") [x, y] = [c.x, c.y];
  }
  return rings;
}

const [out, own = "₹ ő ű ğ ş ı İ ł Ł č š ž ř α β γ Ω я ж अ 漢 ♥ ☺"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
for (const paper of ["a4", "letter"] as Paper[]) for (const set of ["basic", "western", "custom"] as const) {
  const pages = layoutSheet(set, own);
  if (paper === "a4") writeFileSync(`${out}/${set}.json`, JSON.stringify({ area: AREA, row: ROW, pages }));
  writeFileSync(`${out}/${set}-${paper}.pdf`, sheetPdf(pages, paper, drawn));
  pages.forEach((p) => writeFileSync(`${out}/${set}-${paper}-${p.page}.svg`, sheetSvg(p, paper, drawn)));
}
