import type { Ink } from "../types";
import { charColumns, headColumns, packChars } from "./code";
import { AREA, CODE, DOT, dotsOf, MARK, MARKS, ROW, type Cell, type SheetPage } from "./layout";

/** Something printed: an area, as SVG path data with only M, L, C and Z, or a piece of text. Millimetres, y down. */
export type Shape = { d: string; fill: string } | { text: string; x: number; y: number; size: number; bold?: boolean; fill: string };
/**
 * Draws a character the usual fonts do not have. Rings are in units of the letter size, y up, baseline at 0; nothing
 * when this device cannot draw it either.
 */
export type Drawn = (ch: string) => Ink | undefined;

/**
 * The writing zones are pale tints, not lines: large pale areas are easy to see and print well on any printer, yet they
 * have no thin dark parts that could be taken for a pen stroke. Labels are paler than a pen, so that a pen line can be
 * told from them where it runs over one; the hints are too small to be readable when a laser printer makes them grey.
 */
const BLACK = "#000000", DARK = "#1c2733", TEXT = "#4a5663", LABEL = "#74828f", HINT = "#2c3844", ZONE = "#cfe3f6", UPPER = "#e8f1fa";

export const TITLE = "Your handwriting, one character in each box";
const SAY = {
  write: "Use a dark pen and write the way you always do. Small letters fill the darker band, capitals both bands.",
  twice: "Small letters come twice, so that your font can take turns with them. Leave out whatever you do not need.",
  once: "Leave out whatever you do not need.",
  photo: "Then take one photo of the whole page, with all four corner marks in it.",
};

/** Names for characters that are hard to make out when they stand alone. */
const HINTS: Record<string, string> = {
  l: "small L", I: "capital i", 0: "zero", ".": "dot", ",": "comma", ":": "colon", ";": "semicolon", "'": "apostrophe", '"': "quotes", "-": "hyphen", "*": "star", "|": "bar", "_": "underscore", "~": "tilde",
  "^": "caret", "`": "backtick", "·": "middle dot", "•": "bullet", "–": "dash", "‘": "opening", "’": "closing", "“": "opening", "”": "closing", "‚": "low", "„": "low", "°": "degree", "º": "raised o", "ª": "raised a",
};

/** Where the label of a cell and the hint beside it stand: left end and baseline, from the cell's corner, and their size. High up, to leave room for tall letters, quotes and accents. */
const AT = { x: 1.1, y: 3.8, size: 3.7 }, HINT_AT = { x: 3.8, y: 2.5, size: 1.8 };
type Area = [left: number, top: number, right: number, bottom: number];
/** The places a label and its hint may take up at most, whatever font a printer puts in for ours. */
export function labelBoxes({ ch, x, y, w }: Cell): { label: Area; hint?: Area } {
  const label: Area = [x + AT.x - 0.4, y + 0.1, x + AT.x + (USUAL.test(ch) ? AT.size : 9) + 0.4, y + AT.y + 1.1];
  return HINTS[ch] ? { label, hint: [x + HINT_AT.x - 0.3, y + 0.5, Math.min(x + w + 0.5, x + HINT_AT.x + HINTS[ch].length * 0.7 * HINT_AT.size + 0.3), y + HINT_AT.y + 0.7] } : { label };
}

const n = (v: number) => String(+v.toFixed(3));
/** A circle from four curves, the other way round for a hole. */
function circle(x: number, y: number, r: number, hole = false): string {
  const k = 0.5523 * r, s = hole ? -1 : 1, p = (...v: number[]) => v.map(n).join(" ");
  return `M${p(x - r, y)}C${p(x - r, y - s * k, x - k, y - s * r, x, y - s * r)}C${p(x + k, y - s * r, x + r, y - s * k, x + r, y)}C${p(x + r, y + s * k, x + k, y + s * r, x, y + s * r)}C${p(x - k, y + s * r, x - r, y + s * k, x - r, y)}Z`;
}
/** A box with round corners at the top or at the bottom. */
function box(x: number, y: number, w: number, h: number, top: number, bottom: number): string {
  const p = (...v: number[]) => v.map(n).join(" "), X = x + w, Y = y + h, t = 0.45 * top, b = 0.45 * bottom;
  return `M${p(x, y + top)}C${p(x, y + t, x + t, y, x + top, y)}L${p(X - top, y)}C${p(X - t, y, X, y + t, X, y + top)}L${p(X, Y - bottom)}C${p(X, Y - b, X - b, Y, X - bottom, Y)}L${p(x + bottom, Y)}C${p(x + b, Y, x, Y - b, x, Y - bottom)}Z`;
}
/** Which characters the fonts built into every PDF reader have; see `winAnsi` in pdf.ts. */
const USUAL = /^[ -~¡-ÿ€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]$/;

export function sheetShapes(page: SheetPage, drawn: Drawn = () => undefined): Shape[] {
  const out: Shape[] = [], { cells, set } = page, inset = 0.8;
  const ringPath = MARKS.map(([x, y]) => circle(x, y, MARK.ring) + circle(x, y, MARK.gap, true) + circle(x, y, MARK.dot)).join("");
  out.push({ d: ringPath, fill: BLACK });

  // The code: one column per byte, highest bit at the top.
  const dots = (columns: number[], x: number) => columns.map((byte, c) => Array.from({ length: 8 }, (_, r) => ((byte >> (7 - r)) & 1 ? circle(x + c + 0.5, CODE.y + r + 0.5, CODE.dot) : "")).join("")).join("");
  const chars = set === "custom" ? packChars(cells.map((c) => c.ch)) : [], head = headColumns({ set, page: page.page, pages: page.pages, size: chars.length });
  out.push({ d: CODE.heads.map((x) => dots(head, x)).join("") + (chars.length ? dots(charColumns(chars), CODE.chars) : ""), fill: BLACK });

  out.push({ text: TITLE, x: 12.5, y: 6.4, size: 5.2, bold: true, fill: DARK });
  const twice = new Set(cells.map((c) => c.ch)).size < cells.length;
  [SAY.write, ...(twice ? [SAY.twice, SAY.photo] : [`${SAY.once} ${SAY.photo}`])].forEach((text, i) => out.push({ text, x: 12.5, y: 12 + i * 4.1, size: 3, fill: TEXT }));
  if (page.pages > 1) out.push({ text: `Page ${page.page} of ${page.pages}`, x: 157, y: 6.4, size: 3, fill: TEXT });

  let zone = "", upper = "";
  for (const { x, y, w } of cells) {
    upper += box(x + inset, y + ROW.top, w - 2 * inset, ROW.middle - ROW.top, 0.9, 0);
    zone += box(x + inset, y + ROW.middle, w - 2 * inset, ROW.base - ROW.middle, 0, 0.9);
  }
  out.push({ d: upper, fill: UPPER }, { d: zone, fill: ZONE });

  out.push({ d: dotsOf(cells).map(([x, y]) => circle(x, y, DOT)).join(""), fill: BLACK });

  for (const { ch, x, y } of cells) {
    const at = { x: x + AT.x, y: y + AT.y }, size = AT.size, shape = USUAL.test(ch) ? undefined : drawn(ch);
    if (shape) out.push({ d: shape.map((r) => `M${r.map(([u, v]) => `${n(at.x + u * size)} ${n(at.y - v * size)}`).join("L")}Z`).join(""), fill: LABEL });
    else if (USUAL.test(ch)) out.push({ text: ch, ...at, size, bold: true, fill: LABEL });
    else out.push({ text: `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`, ...at, size: 2.4, fill: LABEL });
    if (HINTS[ch]) out.push({ text: HINTS[ch], x: x + HINT_AT.x, y: y + HINT_AT.y, size: HINT_AT.size, fill: HINT });
  }
  return out;
}

/** The printed area in the middle of the paper. */
export const marginOf = (paper: { w: number; h: number }) => ({ x: (paper.w - AREA.w) / 2, y: (paper.h - AREA.h) / 2 });
