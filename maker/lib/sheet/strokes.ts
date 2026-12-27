import { clamp } from "../pen/geom";
import { penOf } from "../photo/frame";
import { blobs, bridge, type Blob } from "../photo/ink";
import { blur, extreme, map8, mapF, type Map8, type MapF } from "../photo/raster";
import { ROW, type Cell } from "./layout";
import { Print } from "./print";
import { darkness, inkSeen, smearOf, type Seen } from "./smear";

/**
 * The page seen straight from above. Pixel column x covers the sheet from x0 + x / scale millimetres on. `inside` tells
 * for every square millimetre whether it was in the photo at all.
 */
export type Flat = { grey: Map8; x0: number; y0: number; scale: number; inside: Map8 };

/** What a pen wrote in the rows of cells, in pixels. The first row of pixels is `top` rows below that of the page. */
export type Strokes = {
  top: number;
  ink: MapF;
  /** How dark the edge of a stroke is around each place: the outline of a letter runs where the ink is just that dark. */
  edge: MapF;
  /** The piece of ink each pixel belongs to, and all pieces that are neither dust nor print, the largest first. */
  label: Int32Array;
  pieces: Blob[];
  /** How dark each piece is at its darkest, by its number. */
  peak: Float32Array;
  /** Pieces that may have some print stuck to them, because the pen ran over it. */
  stuck: Set<Blob>;
  /** The width of the pen as it looks, in pixels, how dark it usually is, and how much wider than they are lines look. */
  pen: number;
  full: number;
  looks: Seen["looks"];
  /** From the sheet's millimetres to these pixels. */
  X: (mm: number) => number;
  Y: (mm: number) => number;
};

/** Finds the strokes of the pen on a flattened page, without anything that was printed. */
export function strokesOn(flat: Flat, cells: Cell[]): Strokes {
  const { grey, x0, y0, scale: S, inside } = flat, w = grey.w;
  const top = Math.round(ROW.first - 3 - y0) * S, h = Math.round((cells[cells.length - 1].y + ROW.pitch + 4 - y0) * S) - top;
  const X = (mm: number) => (mm - x0) * S, Y = (mm: number) => (mm - y0) * S - top;
  const rows: Map8 = { w, h, d: grey.d.subarray(top * w, (top + h) * w) }, there = { step: S, on: { w: inside.w, h: Math.ceil(h / S), d: inside.d.subarray((top / S) * inside.w) } };
  const { ink, noise, looks } = inkSeen(rows, there, smearOf(flat), S), print = new Print(ink, cells, X, Y, Math.max(0.1, 6 * noise));
  const full = darkness({ ink, noise }), { edge, on, pen } = edges(ink, Math.max(3 * noise, 0.2 * full), 0.6 * full, S);
  print.takeOut(edge, on, full);
  bridge(on, ink, (i) => edge.d[i], pen);
  const { label, list } = blobs(on), peak = new Float32Array(list.length + 1);
  for (let i = 0; i < label.length; i++) if (label[i] && ink.d[i] > peak[label[i]]) peak[label[i]] = ink.d[i];
  // Dust is tiny, and what is left of the printed bands is pale all over, while even a pencil is dark somewhere.
  const pieces = list.filter((p) => p.size > 0.45 * pen * pen && peak[p.id] > 0.4 * full).sort((a, b) => b.size - a.size);
  return { top, ink, edge, label, pieces, peak, stuck: print.stuckTo(pieces, label), pen, full, looks, X, Y };
}

/**
 * The edge of a stroke is where its ink is half as dark as usual around there. "Usual" is the average over the nearby
 * ink, weighted by the ink itself: pencils leave light and dark patches along a stroke, and following the darkest spots
 * would make the light patches thin or break them. All of this is worked out for blocks of two by two pixels.
 */
function edges(ink: MapF, least: number, most: number, S: number): { edge: MapF; on: Map8; pen: number } {
  const { w, h, d } = ink, W = (w + 1) >> 1, H = (h + 1) >> 1, sum = mapF(W, H), squares = mapF(W, H), peak = mapF(W, H), edge = mapF(w, h), on = map8(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, row = (y >> 1) * W; x < w; x++, i++) {
    if (d[i] < least) continue;
    const j = row + (x >> 1);
    sum.d[j] += d[i];
    squares.d[j] += d[i] * d[i];
    if (d[i] > peak.d[j]) peak.d[j] = d[i];
  }
  const a = blur(sum, 0.33 * S).d, b = blur(squares, 0.33 * S).d;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, row = (y >> 1) * W; x < w; x++, i++) {
    const j = row + (x >> 1);
    edge.d[i] = a[j] > 1e-3 ? clamp((0.5 * b[j]) / a[j], least, most) : most;
    if (d[i] > edge.d[i]) on.d[i] = 1;
  }
  // Where even the darkest ink close by is light, the pen hardly touched the paper; there it is that ink that counts.
  const pen = penOf(on), near = extreme(peak, 1, true).d;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, row = (y >> 1) * W; x < w; x++, i++) {
    const light = 0.4 * near[row + (x >> 1)];
    if (light > edge.d[i]) continue;
    edge.d[i] = Math.max(least, light);
    if (d[i] > edge.d[i]) on.d[i] = 1;
  }
  return { edge, on, pen };
}
