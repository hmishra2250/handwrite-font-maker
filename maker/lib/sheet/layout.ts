import { packChars, TEXT_COLUMNS, textColumns } from "./code";

/**
 * Which character goes where on the printed sheet. Everything is in millimetres from the top left of the printed area,
 * y down. The area fits on A4 and on US Letter with margins any printer can manage, so both papers share one layout and
 * nothing goes wrong when a sheet is printed on the other one.
 */
export type SheetSet = "basic" | "western" | "custom";
export type Paper = "a4" | "letter";
export const PAPER: Record<Paper, { w: number; h: number }> = { a4: { w: 210, h: 297 }, letter: { w: 215.9, h: 279.4 } };
export const AREA = { w: 186, h: 255 };

/** Round marks in the corners, clockwise from the top left: a dot in a ring, all three bands equally wide. */
export const MARKS: [number, number][] = [[4, 4], [182, 4], [182, 251], [4, 251]];
export const MARK = { dot: 1.4, gap: 2.7, ring: 4 };

/** Rows of cells. The last three are measured from the top of a row. A capital is as high as on 9 mm school paper. */
export const ROW = { first: 25, pitch: 24, most: 9, top: 9.4, middle: 11.8, base: 15.8 };
/** Small dots at the corners of the cells. They show how the paper is bent. */
export const DOT = 0.3;
/**
 * The printed code, in the foot between the corner marks: columns of eight dots, one millimetre apart. The head is there
 * twice, so that either lower corner may be covered; the visitor's own characters stand between the two.
 */
export const CODE = { y: 247, heads: [11, 164], chars: 25, dot: 0.44 };

export type Cell = { ch: string; row: number; x: number; y: number; w: number };
export type SheetPage = { set: SheetSet; page: number; pages: number; cells: Cell[] };

const SMALL = ["abcdefghijklm", "nopqrstuvwxyz"], COLUMNS = 13, MOST_PAGES = 16;
/** What is on a US keyboard, with the small letters twice: 6 rows of 13 and 3 rows of 14, all full. */
const BASIC = [...SMALL, "ABCDEFGHIJKLM", "NOPQRSTUVWXYZ", ...SMALL, "0123456789+-*=", ".,:;!?'\"()&@#$", "%/\\|_~^`<>[]{}"];
const WESTERN = ["àáâãäåæçèéêëì", "íîïðñòóôõöøœù", "úûüýÿþßÀÁÂÃÄÅ", "ÆÇÈÉÊËÌÍÎÏÐÑÒ", "ÓÔÕÖØŒÙÚÛÜÝŸÞ", "‘’“”‚„«»‹›¡¿·…", "€£¥¢–—•°§©®™ªº"];
const FIXED = { basic: [BASIC], western: [BASIC, WESTERN] };

/** All pages of a sheet. For "custom", `typed` is what the visitor typed. */
export function layoutSheet(set: SheetSet, typed = ""): SheetPage[] {
  if (set !== "custom") return FIXED[set].map((_, i) => sheetPage(set, i + 1, FIXED[set].length));
  const pages: string[][] = [];
  for (const ch of customChars(typed)) {
    const last = pages[pages.length - 1];
    // A page is full when it has no room for another cell, or when the printed code has no room for another character.
    if (last && last.length < COLUMNS * ROW.most && textColumns(packChars([...last, ch]).length) <= TEXT_COLUMNS) last.push(ch);
    else pages.push([ch]);
  }
  return pages.slice(0, MOST_PAGES).map((chars, i, all) => sheetPage(set, i + 1, all.length, chars));
}

/** One page, from what its printed code says. */
export function sheetPage(set: SheetSet, page: number, pages: number, chars: string[] = []): SheetPage {
  const rows = set === "custom" ? Array.from({ length: Math.ceil(chars.length / COLUMNS) }, (_, r) => chars.slice(r * COLUMNS, (r + 1) * COLUMNS)) : (FIXED[set][page - 1] ?? []);
  const cells = rows.flatMap((chars, row) => {
    // A row that is not full keeps the usual width.
    const all = [...chars], w = AREA.w / Math.max(COLUMNS, all.length);
    return all.map((ch, i): Cell => ({ ch, row, x: i * w, y: ROW.first + row * ROW.pitch, w }));
  });
  return { set, page, pages, cells };
}

/** Where the small dots are: at every corner of a cell. The lower corners belong to the row below, if there is one. */
export function dotsOf(cells: Cell[]): [number, number][] {
  const all = cells.flatMap(({ x, y, w, row }): [number, number][] => {
    const y1 = y + ROW.pitch, last = !cells.some((c) => c.row === row + 1 && c.x < x + w - 1);
    return [[x, y], [x + w, y], ...(last ? [[x, y1], [x + w, y1]] as [number, number][] : [])];
  });
  return all.filter(([x, y], i) => !all.slice(0, i).some((d) => Math.abs(d[0] - x) < 0.01 && d[1] === y));
}

/** The visitor's own characters, each once, in the order typed, without spaces and characters that cannot be seen. */
export const customChars = (typed: string): string[] => [...new Set(typed.normalize("NFC"))].filter((c) => !/[\p{Z}\p{C}\p{Variation_Selector}]/u.test(c));
