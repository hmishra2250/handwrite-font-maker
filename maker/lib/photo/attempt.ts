import { align, fitOf, guess, lookWith, type Alignment, type Guesses, type Text } from "./align";
import { makeFrame, plainer, type FirstLook, type Frame } from "./frame";
import { cutPieces, type Pieces } from "./pieces";
import type { Reader } from "./reader";

/** A page read once: straightened, cut into pieces, each letter of the text looked for. `fit` says how much of the ink makes sense that way. */
export type Attempt = { frame: Frame; pieces: Pieces; seen: Guesses; alignment: Alignment; fit: number };

/** A page that fits this well has the right size, nothing is gained by trying another; and the other must fit clearly better. Tried on 274 photos and 211 real pages. */
export const ENOUGH = 0.6, CLEARLY = 0.05;

/**
 * Reads a page whose first look was taken. Faint strokes break into crumbs and make the writing look too small, joined-up
 * writing makes it look too large. Where two ways to tell the size disagree, both are tried, and the one that reads better stays.
 * `only`: just that size, or with "once" a single reading, to see whether it is worth the rest.
 */
export function attempt(rgba: ArrayLike<number>, w: number, h: number, look: FirstLook, text: Text, reader: Reader, say: (step: "pieces" | "reading" | "matching") => void = () => {}, only?: "rough" | "other" | "once"): Attempt | null {
  const rows = new Set(text.chars.map((c) => c.line)).size;
  // Every further reading only says that it is still at work: the visitor's page gives up on one that is silent for long.
  const still = () => say("matching");
  const one = (frame: Frame | null, tell: typeof say): Attempt | null => {
    if (!frame) return null;
    const read = (expect: number, tell: typeof say): Omit<Attempt, "frame"> => {
      tell("pieces");
      const pieces = cutPieces(frame.on, frame.ink, frame.size, frame.pen, undefined, frame.full, expect);
      tell("reading");
      const seen = guess(pieces, reader, frame.pen, frame.size);
      tell("matching");
      const alignment = align(pieces, text, seen, frame.pen, frame.size, lookWith(pieces, reader, frame.pen, frame.size));
      return { pieces, seen, alignment, fit: fitOf(pieces, alignment) };
    }, plain = read(0, tell), many = plain.pieces.lines - rows;
    // A line or two more than the text has may be loose tails and dots between the lines. Or someone broke the lines elsewhere.
    const fewer = only !== "once" && rows > 2 && (many === 1 || many === 2) ? read(rows, still) : plain;
    return { frame, ...(fewer.fit > plain.fit ? fewer : plain) };
  };
  /** Faint strokes go on or they do not: where the page does not read well, whichever reads better. */
  const both = (seenAs: FirstLook["rough"], tell: typeof say) => {
    const first = one(makeFrame(rgba, w, h, look, seenAs), tell);
    if (!first || first.fit >= ENOUGH || only === "once") return first;
    const second = one(plainer(first.frame), still);
    return second && second.fit > first.fit ? second : first;
  };
  if (only) return both((only === "once" ? null : look[only]) ?? look.rough, say);
  const first = both(look.rough, say);
  if (!look.other || (first?.fit ?? 0) >= ENOUGH) return first;
  still();
  const second = both(look.other, still);
  return !first || (second && second.fit > first.fit + CLEARLY) ? second : first;
}
