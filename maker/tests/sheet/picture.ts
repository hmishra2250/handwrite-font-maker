import sharp from "sharp";
import { apply, fourPoints, warp } from "@/lib/photo/raster";
import { sheetSvg, type SheetPage } from "@/lib/sheet";
import type { Vec } from "@/lib/types";

/** Pixels per millimetre of the printed page before it is photographed, and its size: A4. */
const FINE = 6, W = 210 * FINE, H = 297 * FINE;
export type Photo = [rgba: Uint8ClampedArray, w: number, h: number];

/** Strokes on the sheet, from strokes in millimetres right of a cell's left side and above its baseline. */
export const written = (page: SheetPage, cell: number, strokes: Vec[][]): Vec[][] => strokes.map((s) => s.map(([x, y]): Vec => [page.cells[cell].x + x, page.cells[cell].y + 15.8 - y]));

/**
 * A photo of a printed page with pen strokes on it. `corners` says where the corners of the paper are in the photo: top
 * left, top right, bottom right, bottom left. The desk around it is dark, one side gets less light, and there is noise.
 */
export async function photo(page: SheetPage, strokes: Vec[][], corners: Vec[], w = 1000, h = 1300): Promise<Photo> {
  const ink = strokes.map((s) => `<path d="M${s.map(([x, y]) => `${x + 12} ${y + 21}`).join("L")}" fill="none" stroke="#223" stroke-width="0.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  const printed = await sharp(Buffer.from(sheetSvg(page).replace("</svg>", `${ink.join("")}</svg>`)), { density: 25.4 * FINE }).resize(W, H, { fit: "fill" }).greyscale().raw().toBuffer();
  const back = fourPoints(corners, [[0, 0], [W, 0], [W, H], [0, H]]), seen = warp({ w: W, h: H, d: new Uint8Array(printed) }, back, w, h), rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const [x, y] = apply(back, i % w, Math.floor(i / w)), light = x > 0 && y > 0 && x < W && y < H ? seen.d[i] : 70;
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = light * (0.95 - (0.3 * (i % w)) / w) + ((i * 7919) % 5) - 2;
    rgba[i * 4 + 3] = 255;
  }
  return [rgba, w, h];
}
