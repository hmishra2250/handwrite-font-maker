import { area, bounds, penWidth } from "../pen/geom";
import { thin } from "../pen";
import type { Box, Ink, Letter } from "../types";
import { fingerprint, memo } from "./memo";

/** One writing with everything we need to know about its shape. */
export type Writing = {
  letter: Letter;
  /** Changes when the ink does. */
  key: string;
  ink: Ink;
  box: Box;
  /** The letter without the dot or accent above it. */
  body: Box;
  /** That dot or accent, if it can be told apart from the letter. */
  above?: Box;
  /** In how many pieces the body is. Hardly any letter has more than one, so the others may belong to its neighbours. */
  pieces: number;
  pen: number;
};
const known = memo<Omit<Writing, "letter">>(1500);

/** Marks that do not stand above their letter: the horn of ơ, the dot, comma and hooks below. */
export const NOT_ABOVE = "\u031b\u0323\u0326\u0327\u0328";
/** Whether a character has a dot or an accent above it. ď, ť and ľ have theirs beside them. */
export function topped(ch: string): boolean {
  const [letter, ...marks] = ch.normalize("NFD");
  return "ij".includes(letter) || (marks.some((m) => !NOT_ABOVE.includes(m)) && !"ďťľĽ".includes(ch));
}

export function measure(letter: Letter): Writing {
  const has = topped(letter.ch), key = `${fingerprint(letter.ink)}${has ? "^" : ""}`;
  return {
    letter,
    ...known(key, () => {
      const ink = thin(letter.ink, 0.3), { body, above } = has ? partsOf(ink) : { body: ink, above: [] };
      return { key, ink, box: bounds(ink), body: bounds(body), above: above.length ? bounds(above) : undefined, pieces: body.filter((r) => area(r) > 0).length, pen: penWidth(ink) };
    }),
  };
}

/** Takes the dot or accent off a letter: the pieces that float above the tallest one, with the holes in them. */
export function partsOf(ink: Ink): { body: Ink; above: Ink } {
  const boxes = ink.map((r) => bounds([r])), main = boxes.reduce((a, b) => (b.h > a.h ? b : a), boxes[0]), solid = ink.map((r) => area(r) > 0);
  const up = boxes.filter((b, i) => solid[i] && b.y >= main.y + main.h * 0.8), within = (a: Box, b: Box) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  const floats = boxes.map((b, i) => (solid[i] ? up.includes(b) : up.some((o) => within(b, o))));
  return { body: ink.filter((_, i) => !floats[i]), above: ink.filter((_, i) => floats[i]) };
}
