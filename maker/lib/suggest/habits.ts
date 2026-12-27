import { area, bounds, penWidth } from "../pen/geom";
import type { Ink, Vec } from "../types";
import { spine } from "./spine";

/** Whether there is a bar through a z, Z or 7: somewhere near its middle a narrow band of the letter is then much wider than one slanted stroke. */
function barred(line: Vec[]): boolean {
  const { x, y, w, h } = bounds([line]);
  for (let middle = 0.3; middle < 0.71; middle += 0.05) {
    const band = line.filter((p) => Math.abs((p[1] - y) / h - middle) < 0.05).map((p) => p[0] - x);
    if (Math.max(...band) - Math.min(...band) > 0.25 * w) return true;
  }
  return false;
}

/** Whether the tail of a g, j or y closes to a loop: the ink then has a hole with its middle below the line, or just above it. */
const looped = (ink: Ink): boolean => ink.some((ring) => { const { y, h } = bounds([ring]); return area(ring) < -400 && y + h / 2 < 60; });

/** Characters that share a habit. Someone who does one this way mostly does the others too. */
export const HABITS = ["zZ7", "gjy"];
/**
 * Whether a letter shows the habit of its group. This looks at the ink directly, because a short bar or a small loop
 * hardly counts when whole shapes are compared. The letter stands on the line at its usual size.
 */
export const habitOf = (ch: string, ink: Ink): boolean => (HABITS[0].includes(ch) ? barred(spine(ink, penWidth(ink))) : HABITS[1].includes(ch) && looped(ink));
