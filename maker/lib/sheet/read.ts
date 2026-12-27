import { luma, map8 } from "../photo/raster";
import type { Box, Letter } from "../types";
import { lettersOn } from "./cells";
import { flatten, Lay, pageFrom, readCode } from "./lay";
import { AREA, dotsOf, MARKS, ROW, type SheetSet } from "./layout";
import { findMarks, marksOfASheet, placings } from "./marks";
import type { Flat } from "./strokes";

/**
 * What came out of a photo of the printed sheet. `picture` is the page seen straight from above; `from.box` of the
 * letters and the boxes of the empty cells are in its pixels.
 */
export type SheetRead =
  | { ok: true; set: SheetSet; page: number; pages: number; letters: Letter[]; empty: { ch: string; box: Box }[]; picture: { w: number; h: number; rgba: Uint8ClampedArray } }
  /** no-sheet: there is none in the photo. corner-missing: too much of it is out of view or covered. unclear: too blurred, too small or too dark. empty: nobody wrote on it. */
  | { ok: false; why: "no-sheet" | "corner-missing" | "unclear" | "empty" };

/** Pixels per millimetre of the flattened page, and what it shows: the printed area with some margin. */
const SCALE = 10, SHOWN = { x0: -5, y0: -5, w: AREA.w + 10, h: AREA.h + 10 };

/** Reads a photo, a scan or a screenshot of the printed sheet. `name` goes into the ids of the letters. */
export function readSheet(rgba: ArrayLike<number>, w: number, h: number, name = "s1"): SheetRead {
  const seen = findMarks(rgba, w, h), ways = placings(seen), light = luma(rgba, w, h), code = readCode(light, ways);
  const page = code && pageFrom(light, code.head, new Lay(light, code.way, []).place);
  if (!page) return { ok: false, why: seen.length && seen.length < MARKS.length ? "corner-missing" : ways.length ? "unclear" : "no-sheet" };
  const lay = new Lay(light, code.way, dotsOf(page.cells)), W = SHOWN.w * SCALE, H = SHOWN.h * SCALE;
  // Two marks do not tell how the sheet is tilted. Then nearly all of the small dots must be where they are expected.
  if (code.way.marks.length < 3 && lay.seen < 0.92) return { ok: false, why: "corner-missing" };
  const { rgba: picture, grey } = flatten(rgba, w, h, lay.place, SHOWN.x0, SHOWN.y0, W, H, SCALE), inside = map8(SHOWN.w, SHOWN.h);
  for (let i = 0; i < inside.d.length; i++) {
    const [u, v] = lay.place(SHOWN.x0 + (i % SHOWN.w) + 0.5, SHOWN.y0 + Math.floor(i / SHOWN.w) + 0.5), edge = lay.scaleAt(0, 0) + 2;
    inside.d[i] = u > edge && v > edge && u < w - edge && v < h - edge ? 1 : 0;
  }
  const flat: Flat = { grey, x0: SHOWN.x0, y0: SHOWN.y0, scale: SCALE, inside };
  const { letters, empty } = lettersOn(flat, page, name);
  if (!letters.length) return { ok: false, why: "empty" };
  return { ok: true, set: page.set, page: page.page, pages: page.pages, letters, empty: empty.map(({ ch, x, y, w }) => ({ ch, box: { x: (x - SHOWN.x0) * SCALE, y: (y - SHOWN.y0) * SCALE, w: w * SCALE, h: ROW.pitch * SCALE } })), picture: { w: W, h: H, rgba: picture } };
}

/** Quick check, so that nobody has to say which kind of photo this is. Also true when a corner is out of view. */
export const looksLikeSheet = (rgba: ArrayLike<number>, w: number, h: number): boolean => marksOfASheet(findMarks(rgba, w, h));
