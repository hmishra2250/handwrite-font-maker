import { clamp, median } from "../pen/geom";
import type { Ink, Vec } from "../types";
import { draw } from "./draw";
import type { Lines } from "./neat";
import { boxOf, clipped, place, split, type Shape } from "./shape";

/** What there is to build missing characters from: the person's own letters, standing in place, and their pen. */
export type Kit = {
  own: (ch: string) => Shape | undefined;
  /** The part of an own letter without the dot or accent above it, and that part alone. */
  body: (ch: string) => Shape | undefined;
  /** An accent taken from an accented letter the person wrote. */
  written: (mark: string) => Shape | undefined;
  /** A dot in their hand, standing on y = 0. */
  dot: Shape;
  /** A level stroke in their hand, to make longer dashes, =, − and others from. */
  dash: Shape;
  /** New strokes with their pen, designed for small letters 440 and capitals 700 high and fitted to this person's. */
  draw: (key: string, strokes: Vec[][], pen?: number) => Shape;
  /** The same, but through points of the finished font: for a bar or a stem added to a letter. */
  trace: (key: string, points: Vec[], pen?: number) => Shape;
  pen: number;
  lines: Lines;
  /** How far their upright strokes lean to the right for each unit up. */
  lean: number;
};

/** Letters that begin with a straight upright stroke. */
const STEMS = "hklbBDEFHKLNPR1";
/** The usual lean of someone's stems. Nothing for a slight one, or when too few letters show it. */
function leanOf(letters: Map<string, Shape>): number {
  const all = [...STEMS].flatMap((ch) => {
    const s = letters.get(ch);
    if (!s) return [];
    const { y, h } = boxOf(s), [low, high] = [edge(s.ink, y + h * 0.3), edge(s.ink, y + h * 0.75)];
    return [(high - low) / (h * 0.45)];
  }).filter(Number.isFinite), usual = all.length > 2 ? median(all) : 0;
  return Math.abs(usual) < 0.05 ? 0 : clamp(usual, -0.3, 0.3);
}
/** The leftmost ink at one height. */
function edge(ink: Ink, y: number): number {
  let x = Infinity;
  for (const r of ink) r.forEach(([x0, y0], i) => { const [x1, y1] = r[(i + 1) % r.length]; if (y0 > y !== y1 > y) x = Math.min(x, x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)); });
  return x;
}

export function kitOf(letters: Map<string, Shape>, lines: Lines, pen: number): Kit {
  const written = (mark: string) => {
    const found = [...letters].filter(([ch]) => { const [, first, more] = ch.normalize("NFD"); return first === mark && !more; }).map(([, s]) => split(s).above).filter((s) => s.ink.length);
    return found.sort((a, b) => boxOf(a).h - boxOf(b).h)[found.length >> 1];
  };
  const unit = lines.x / 440, high = (y: number) => (y <= 440 ? y * unit : lines.x + ((y - 440) / 260) * (lines.cap - lines.x));
  const drawing = (key: string, strokes: Vec[][], width = pen) => draw(key, strokes.map((s) => s.map(([x, y]): Vec => [x * unit, high(y)])), width);
  const small = (s: Shape | undefined) => s && s.ink.length === 1 && Math.max(boxOf(s).w, boxOf(s).h) < lines.x * 0.42 ? s : undefined;
  const above = (ch: string) => { const s = letters.get(ch); return s && split(s).above; };
  const dot = small(above("i")) ?? small(above("j")) ?? small(letters.get(".")) ?? drawing(".", [[[0, 0]]]);
  // Some people put a hook on their hyphen. That is fine once, but not twice in every = and over every ā.
  const hyphen = letters.get("-"), level = hyphen && boxOf(hyphen).h < Math.min(pen * 3, boxOf(hyphen).w * 0.5) ? hyphen : undefined;
  return {
    own: (ch) => letters.get(ch), written,
    body: (ch) => {
      const s = letters.get(ch), { body, above } = s ? split(s) : {};
      if (!s || !body || above?.ink.length || boxOf(s).y + boxOf(s).h < lines.x * 1.2) return body;
      // The dot has run into the stem: what rises above the small letters is the dot.
      return clipped(s, lines.x * 1.04);
    },
    dot: place(dot, { x: 0, y: 0 }), dash: level ?? place(drawing("-", [[[0, 0], [190, 8]]]), { y: lines.x * 0.52, atY: 0.5 }), draw: drawing, trace: (key, points, width = pen * 0.92) => draw(key, [points], width), pen, lines, lean: leanOf(letters),
  };
}
