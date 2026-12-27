import { strokesToInk } from "@/lib/pen";
import { median, penWidth } from "@/lib/pen/geom";
import type { Letter, Vec } from "@/lib/types";
import { PEN } from "./Pad";

/** The width of the person's own pen, so that a letter written on the pad goes with those from their page. */
export const usualPen = (letters: Letter[]) => {
  const some = letters.filter((l) => l.source !== "suggested" && /[a-z0-9]/i.test(l.ch)).slice(0, 60).map((l) => l.pen ?? penWidth(l.ink));
  return some.length ? Math.min(120, Math.max(24, median(some))) : PEN;
};
/** A letter written on the pad. */
export function drawnLetter(ch: string, strokes: Vec[][], pen = PEN): Letter {
  const { ink, dx } = strokesToInk(strokes, pen);
  return { id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, ch, source: "drawn", ink, sure: 1, pen, strokes: strokes.map((s) => s.map(([x, y]): Vec => [x + dx, y])) };
}
