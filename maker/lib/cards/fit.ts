import type { Design, Shape } from "./options";
import { photoLayout } from "./layout";

export type Box = { x: number; y: number; w: number; h: number };
export type InkMetrics = { width: number; left: number; right: number; ascent: number; descent: number };
export type Measurer = (text: string, size: number) => InkMetrics;
export type FittedLine = { text: string; x: number; baseline: number; ink: Box };
export type FittedText = { size: number; lines: FittedLine[] };
export const MIN_SIZE = 54;
export const WIDTH = 1080;
export const heightFor = (shape: Shape) => shape === "story" ? 1920 : 1350;
export const normalMessage = (text: string) => text.replace(/\r\n?/g, "\n").normalize("NFC").trim();

/** Artwork and handwriting share this geometry, including the clear footer for a credit. */
export function cardGeometry(design: Design, shape: Shape, credit = false) {
  const height = heightFor(shape), artHeight = height - (credit ? shape === "story" ? 300 : 100 : 0), end = shape === "story" ? 200 : 90;
  let box: Box = { x: 110, y: artHeight * .075, w: 860, h: artHeight * .5 };
  let ink = "#1B2A6B", maxSize = 128, align: "left" | "center" = "center";
  if (design === "note") { box = { x: 127, y: 218, w: 826, h: artHeight - 373 }; ink = "#203879"; maxSize = 117; align = "left"; }
  if (design === "cake") { box = { x: 98, y: artHeight * .085, w: 884, h: artHeight * .45 }; ink = "#652443"; }
  if (design === "sunrise") { box = { x: 105, y: artHeight * .07, w: 870, h: artHeight * .47 }; ink = "#123A4D"; }
  if (design === "lemons") { const s = Math.min(1.25, Math.max(.74, artHeight / 1350)); box = { x: 150, y: 366 * s, w: 780, h: artHeight - 746 * s }; ink = "#1C3A78"; }
  if (design === "fireworks") { box = { x: 110, y: artHeight * .31, w: 860, h: artHeight * .42 }; ink = "#1D3FA8"; }
  if (design === "recipe") { box = { x: 110, y: 290, w: 864, h: artHeight - 412 }; ink = "#254938"; maxSize = 88; align = "left"; }
  if (["jam", "things", "letter"].includes(design)) { box = { x: 140, y: artHeight * .25, w: 800, h: artHeight * .5 }; ink = "#3d278e"; }
  const picture = photoLayout(design, artHeight);
  if (picture) { box = picture.box; ink = picture.ink; maxSize = picture.maxSize; }
  const x = Math.max(72, box.x), y = Math.max(end, box.y), right = Math.min(WIDTH - 72, box.x + box.w), bottom = Math.min(height - end, artHeight - (credit ? 10 : 0), box.y + box.h);
  return { height, artHeight, box: { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) }, ink, maxSize, align,
    credit: credit ? { x: 72, y: artHeight + 12, w: WIDTH - 144, h: 70 } : undefined };
}

function wrap(text: string, size: number, width: number, measure: Measurer): string[] | null {
  const fits = (s: string) => { const m = measure(s, size); return Math.max(m.width, m.left + m.right) <= width; };
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let row = paragraph.match(/^\s+/u)?.[0] ?? "";
    for (const word of paragraph.match(/\S+\s*/gu) ?? []) {
      if (!fits(word.trimEnd())) return null;
      if (row && !fits((row + word).trimEnd())) { lines.push(row.trimEnd()); row = word; }
      else row += word;
    }
    lines.push(row.trimEnd());
  }
  return lines;
}

/** Breaks the lines of each paragraph so that they come out about equally long, with as many lines as before: no word is left alone on the last one. */
function balanced(text: string, size: number, width: number, measure: Measurer): string[] | null {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let best = wrap(paragraph, size, width, measure);
    if (!best) return null;
    for (let low = width / 2, high = width, i = 0; best.length > 1 && i < 8; i++) {
      const mid = (low + high) / 2, narrow = wrap(paragraph, size, mid, measure);
      if (narrow?.length === best.length) { best = narrow; high = mid; } else low = mid;
    }
    lines.push(...best);
  }
  return lines;
}

/** Whole words and explicit blank lines survive fitting. Failing never clips or invents content. */
export function fitText(text: string, box: Box, maxSize: number, align: "left" | "center", measure: Measurer): FittedText | null {
  const message = normalMessage(text);
  if (!message) return { size: maxSize, lines: [] };
  if (![box.x, box.y, box.w, box.h, maxSize].every(Number.isFinite) || box.w <= 0 || box.h <= 0) return null;
  for (let size = Math.floor(maxSize); size >= MIN_SIZE; size--) {
    const lines = wrap(message, size, box.w - 4, measure);
    if (!lines) continue;
    const metrics = lines.map((line) => measure(line, size));
    if (metrics.some((m) => Object.values(m).some((v) => !Number.isFinite(v)))) continue;
    const asc = Math.max(size * .65, ...metrics.map((m) => m.ascent)), desc = Math.max(size * .15, ...metrics.map((m) => m.descent));
    const leading = Math.max(size * 1.2, asc + desc + size * .1), height = asc + desc + (lines.length - 1) * leading;
    if (height > box.h - 4) continue;
    if (align === "center") balanced(message, size, box.w - 4, measure)!.forEach((line, i) => { lines[i] = line; metrics[i] = measure(line, size); });
    const top = box.y + (box.h - height) / 2;
    return { size, lines: lines.map((text, i) => {
      const m = metrics[i], width = m.left + m.right, x = box.x + (align === "left" ? 2 : (box.w - width) / 2) + m.left;
      const baseline = top + asc + i * leading;
      return { text, x, baseline, ink: { x: x - m.left, y: baseline - m.ascent, w: width, h: m.ascent + m.descent } };
    }) };
  }
  return null;
}
