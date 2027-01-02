import { outline, settle } from "../photo/trace";
import type { Letter } from "../types";
import type { Bits, Page } from "./ask";

let last: { id: string; ink: Float32Array; edge: Float32Array } | null = null;
/** How much ink is at every pixel of a kept page. The last page is remembered, because letters are changed one after another. */
async function inkOf(page: Page) {
  if (last?.id === page.id) return last;
  const bitmap = await createImageBitmap(page.scan), canvas = new OffscreenCanvas(page.w, page.h), g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bitmap, 0, 0);
  bitmap.close();
  const { data } = g.getImageData(0, 0, page.w, page.h), ink = new Float32Array(page.w * page.h);
  for (let i = 0; i < ink.length; i++) ink[i] = data[i * 4 + 3] / 255;
  return (last = { id: page.id, ink, edge: new Float32Array(ink.length).fill(0.5) });
}

/** The line of writing that most of the ink belongs to. A loop from the row above may hang on to a letter. */
export function lineOf({ list }: Pick<Bits, "list">, ids: number[]): number {
  const much = new Map<number, number>();
  for (const { line, box: [x0, y0, x1, y1] } of ids.map((i) => list[i - 1])) much.set(line, (much.get(line) ?? 0) + (x1 - x0 + 1) * (y1 - y0 + 1));
  return [...much].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/** The same letter made of other bits of ink on its page. Null when nothing is left. */
export async function retrace(page: Page, letter: Letter, ids: number[]): Promise<Letter | null> {
  const { bits, w, h } = page;
  if (!bits || !ids.length) return null;
  const { ink, edge } = await inkOf(page), boxes = ids.map((i) => bits.list[i - 1].box), owner = new Int8Array(bits.list.length + 1);
  ids.forEach((i) => (owner[i] = 1));
  const b = { x0: Math.min(...boxes.map((q) => q[0])), y0: Math.min(...boxes.map((q) => q[1])), x1: Math.max(...boxes.map((q) => q[2])), y1: Math.max(...boxes.map((q) => q[3])) };
  const shape = outline({ ink: { w, h, d: ink }, edge: { w, h, d: edge } }, { map: bits.map, w, h }, owner, 1, b), line = bits.lines[lineOf(bits, ids)];
  const set = shape && settle(shape, line ? (x) => line[0] + ((line[1] - line[0]) * x) / w : () => b.y1, bits.scale, bits.pen);
  // The person chose these bits themselves, so there is nothing left to check.
  return set && { ...letter, ink: set.ink, sure: 1, flags: undefined, from: { page: page.id, box: { x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1 } } };
}
