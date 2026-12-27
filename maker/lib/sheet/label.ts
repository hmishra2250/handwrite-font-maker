import { thin } from "../pen";
import { mapF } from "../photo/raster";
import { march } from "../photo/trace";
import type { Ink, Vec } from "../types";

const SIZE = 128, PAD = 48, SIDE = SIZE + 2 * PAD, BASE = PAD + SIZE * 0.85;
let pen: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;

/** How much of each pixel the text covers, 0 to 255. */
function cover(text: string): Uint8ClampedArray {
  pen ??= (typeof OffscreenCanvas === "undefined" ? Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE }) : new OffscreenCanvas(SIDE, SIDE)).getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  pen.clearRect(0, 0, SIDE, SIDE);
  pen.font = `bold ${SIZE}px Helvetica, Arial, sans-serif`;
  pen.fillText(text, PAD, BASE);
  return pen.getImageData(0, 0, SIDE, SIDE).data.filter((_, i) => i % 4 === 3);
}

/**
 * Draws a character with the fonts of the visitor's device, for labels that the fonts built into PDF readers lack.
 * Nothing when the device has no font for it either: it then shows the same box as for a character that does not exist.
 */
export function drawLabel(ch: string): Ink | undefined {
  const seen = cover(ch), none = cover("\u{10FFFF}"), v = mapF(SIDE, SIDE);
  if (seen.every((a, i) => a === none[i]) || !seen.some((a) => a > 127)) return undefined;
  seen.forEach((a, i) => (v.d[i] = a / 255 - 0.5));
  return thin(march(v.d, SIDE, SIDE).map((r) => r.map(([x, y]): Vec => [x + 0.5 - PAD, BASE - y - 0.5])), 0.3).map((r) => r.map(([x, y]): Vec => [x / SIZE, y / SIZE]));
}
