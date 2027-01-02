import { FillRule, intersectD } from "clipper2-ts";
import { inkToOutline } from "../font/outline";
import { clean } from "../pen";
import { area, bounds, penWidth } from "../pen/geom";
import type { Box, Cubic, Ink, Outline, Vec } from "../types";
import { grow } from "./grow";
import { partsOf } from "./measure";
import { memo, short } from "./memo";

/** Ink where it will stand in the font, with the baseline at 0. Two shapes with the same key are the same. */
export type Shape = { key: string; ink: Ink; /** Smooth curves around the ink. They cost far more than the rest, so they are made when asked for. */ curves: () => Outline };

const fitted = memo<Outline>(1500), made = memo<Shape>(1500), boxes = new WeakMap<Ink, Box>();
/** A white speck where strokes cross, too small to be the eye of a letter. It would only show as dirt in large print. */
const pinhole = (r: Vec[]) => { const a = area(r); return a < 0 && a > -150; };
export const shapeOf = (ink: Ink, key: string): Shape => ({ key, ink, curves: () => fitted(key, () => inkToOutline(ink.filter((r) => !pinhole(r)))) });

export function boxOf({ ink }: Shape): Box {
  if (!boxes.has(ink)) boxes.set(ink, bounds(ink));
  return boxes.get(ink)!;
}

/** Scales and moves a shape. */
export function put(s: Shape, { sx = 1, sy = sx, dx = 0, dy = 0 }: { sx?: number; sy?: number; dx?: number; dy?: number }): Shape {
  if (sx === 1 && sy === 1 && !dx && !dy) return s;
  return change(s, `${sx} ${sy} ${dx} ${dy}`, ([x, y]) => [x * sx + dx, y * sy + dy], sx * sy < 0);
}

/** Moves every point by some rule. `mirrored` keeps outer edges anticlockwise when the rule turns the shape over. */
function change({ key, ink, curves }: Shape, name: string, rule: (p: Vec) => Vec, mirrored = false): Shape {
  return {
    key: short(`${key} ${name}`),
    ink: ink.map((r) => (mirrored ? r.map(rule).reverse() : r.map(rule))),
    curves: () => {
      const moved = curves().map((c) => c.map(([a, b, d, e]): Cubic => [rule(a), rule(b), rule(d), rule(e)]));
      return mirrored ? moved.map((c) => c.map(([a, b, d, e]): Cubic => [e, d, b, a]).reverse()) : moved;
    },
  };
}

/** Moves a shape so that a part of its box (0 low or left, 0.5 middle, 1 high or right) is at x or y. */
export function place(s: Shape, { x, atX = 0.5, y, atY = 0 }: { x?: number; atX?: number; y?: number; atY?: number }): Shape {
  const b = boxOf(s);
  return put(s, { dx: x === undefined ? 0 : Math.round(x - b.x - b.w * atX), dy: y === undefined ? 0 : Math.round(y - b.y - b.h * atY) });
}

/** Curves leaned over and moved sideways. They are not set on whole units: only lib/font can do that without putting kinks into them. */
export function leaned(outline: Outline, lean: number, dx = 0): Outline {
  const at = ([x, y]: Vec): Vec => [x + y * lean + dx, y];
  return outline.map((c) => c.map(([a, b, d, e]): Cubic => [at(a), at(b), at(d), at(e)]));
}

/** A letter without the dot or accent above it, and that dot or accent. */
export function split(s: Shape): { body: Shape; above: Shape } {
  const { body, above } = partsOf(s.ink);
  return { body: shapeOf(body, short(`${s.key} body`)), above: shapeOf(above, short(`${s.key} above`)) };
}

const joined = (shapes: Shape[]) => short(shapes.map((s) => s.key).join(" + "));
/** Shapes that do not touch, as one. */
export const beside = (...shapes: Shape[]): Shape => ({ key: joined(shapes), ink: shapes.flatMap((s) => s.ink), curves: () => shapes.flatMap((s) => s.curves()) });
/** Shapes that may touch, merged into one. */
export const merged = (...shapes: Shape[]): Shape => { const key = `${joined(shapes)} merged`; return made(key, () => shapeOf(clean(shapes.flatMap((s) => s.ink)), key)); };
/** Half a turn around its own middle: the way ? becomes ¿ and ’ becomes ‘. */
export const turned = (s: Shape): Shape => { const { x, y, w, h } = boxOf(s); return put(s, { sx: -1, dx: 2 * x + w, dy: 2 * y + h }); };
export const mirrored = (s: Shape): Shape => { const { x, w } = boxOf(s); return put(s, { sx: -1, sy: 1, dx: 2 * x + w }); };

/** Scales a shape and brings its strokes back to about `pen` wide: a shrunken letter would look like a lighter pen. */
export function resized(s: Shape, k: number, pen: number): Shape {
  const key = short(`${s.key} x${k} ${pen}`);
  return made(key, () => {
    const { ink } = put(s, { sx: k });
    return shapeOf(grow(ink, Math.round(pen - penWidth(s.ink) * k) / 2, `${s.key} x${k}`), key);
  });
}

/** Makes a dash `width` wide by pulling its middle apart or together, so that both ends keep their shape. */
export function stretched(s: Shape, width: number): Shape {
  const { x, w, h } = boxOf(s), end = Math.min(h, w * 0.3, width * 0.3), k = (width - 2 * end) / (w - 2 * end);
  return change(s, `w${width}`, ([px, py]) => { const d = px - x; return [x + (d < end ? d : d > w - end ? d - w + width : end + (d - end) * k), py]; });
}

/** What lies below a level line. */
export function clipped(s: Shape, top: number): Shape {
  const key = short(`${s.key} below ${Math.round(top)}`);
  return made(key, () => {
    const { x, y, w } = boxOf(s), toD = (r: Vec[]) => r.map(([x, y]) => ({ x, y })), frame: Vec[] = [[x - 9, y - 9], [x + w + 9, y - 9], [x + w + 9, top], [x - 9, top]];
    return shapeOf(clean(intersectD(s.ink.map(toD), [toD(frame)], FillRule.NonZero, 2).map((r) => r.map((p): Vec => [p.x, p.y]))), key);
  });
}

/** A stroke that runs up or down, turned until both of its ends are equally high. */
export function levelled(s: Shape): Shape {
  const { x, w } = boxOf(s), at = (from: number, to: number) => {
    const ys = s.ink.flat().filter((p) => p[0] >= x + w * from && p[0] <= x + w * to).map((p) => p[1]);
    return (Math.min(...ys) + Math.max(...ys)) / 2;
  }, rise = (at(0.8, 1) - at(0, 0.2)) / (w * 0.8);
  return Number.isFinite(rise) && Math.abs(rise) > 0.03 ? change(s, `level ${rise.toFixed(3)}`, ([px, py]) => [px, py - rise * (px - x - w / 2)]) : s;
}
