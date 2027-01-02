import { align, fitOf, foundOf, guess, lookWith, type Alignment, type Guesses, type Text } from "./align";
import { lookAtAll, lookOn, makeFrame, plainer, type FirstLook, type Frame } from "./frame";
import { cutPieces, type Pieces } from "./pieces";
import { counted, type Reader } from "./reader";

/** A page read once: straightened, cut into pieces, each letter of the text looked for. `fit` says how much of the ink makes sense that way. */
export type Attempt = { frame: Frame; pieces: Pieces; seen: Guesses; alignment: Alignment; fit: number };

/** A page that fits this well has the right size, nothing is gained by trying another; and the other must fit clearly better. Tried on 274 photos and 211 real pages. */
export const ENOUGH = 0.6, CLEARLY = 0.05;

/**
 * A photo that does not read well is tried in other ways, but not for minutes. `shown`: after so many pictures shown to the
 * reader no further try begins; ordinary photos need 1,500 to 7,000. `crowd`: a further try with this many times more pieces
 * than the text has letters sees the grain of a table and not writing; ordinary pages have 2 to 4 times as many.
 * `hopeless`, and at least `many`: then even the first try ends there.
 */
export const LIMITS = { shown: 24000, crowd: 8, hopeless: 20, many: 8000 };

/**
 * Reads a page whose first look was taken. Faint strokes break into crumbs and make the writing look too small, joined-up
 * writing makes it look too large. Where two ways to tell the size disagree, both are tried, and the one that reads better stays.
 * `only`: just that size, or with "once" a single reading, to see whether it is worth the rest.
 */
export function attempt(rgba: ArrayLike<number>, w: number, h: number, look: FirstLook, text: Text, reader: Reader, say: (step: "pieces" | "reading" | "matching") => void = () => {}, only?: "rough" | "other" | "once"): Attempt | null {
  const rows = new Set(text.chars.map((c) => c.line)).size, eye = counted(reader), tired = () => eye.shown > LIMITS.shown;
  // Every further reading only says that it is still at work: the visitor's page gives up on one that is silent for long.
  const still = () => say("matching");
  const one = (frame: Frame | null, tell: typeof say): Attempt | null => {
    if (!frame) return null;
    const read = (expect: number, tell: typeof say): Omit<Attempt, "frame"> | null => {
      tell("pieces");
      const pieces = cutPieces(frame.on, frame.ink, frame.size, frame.pen, undefined, frame.full, expect), n = pieces.list.length, letters = text.chars.length;
      if (tell === still && n > LIMITS.crowd * letters) return null;
      if (n > LIMITS.many && n > LIMITS.hopeless * letters) return { pieces, seen: { slot: new Int32Array(0), chance: new Float32Array(0), answers: eye.answers, count: 0 }, alignment: { matches: [], lines: [], cost: Infinity, left: pieces.list.map((p) => p.id) }, fit: 0 };
      tell("reading");
      const seen = guess(pieces, eye, frame.pen, frame.size, () => tell("reading"));
      tell("matching");
      const alignment = align(pieces, text, seen, frame.pen, frame.size, lookWith(pieces, eye, frame.pen, frame.size, () => tell("matching")));
      return { pieces, seen, alignment, fit: fitOf(pieces, alignment) };
    }, plain = read(0, tell);
    if (!plain) return null;
    const many = plain.pieces.lines - rows;
    // A line or two more than the text has may be loose tails and dots between the lines. Or someone broke the lines elsewhere.
    const fewer = (only !== "once" && rows > 2 && (many === 1 || many === 2) && !tired() && read(rows, still)) || plain;
    return { frame, ...(fewer.fit > plain.fit ? fewer : plain) };
  };
  /** Faint strokes go on or they do not: where the page does not read well, whichever reads better. */
  const both = (seenAs: FirstLook["rough"], tell: typeof say, on = look) => {
    const first = one(makeFrame(rgba, w, h, on, seenAs), tell);
    if (!first || first.fit >= ENOUGH || only === "once" || tired()) return first;
    const second = one(plainer(first.frame), still);
    return second && second.fit > first.fit ? second : first;
  };
  if (only) return both((only === "once" ? null : look[only]) ?? look.rough, say);
  const first = both(look.rough, say);
  let best = first;
  if (look.other && (first?.fit ?? 0) < ENOUGH && !tired()) {
    still();
    const second = both(look.other, still);
    if (!first || (second && second.fit > first.fit + CLEARLY)) best = second;
  }
  // The straight rim of a shadow can pass for the edge of the sheet. Where part of the text is missing and there is more writing around, the whole photo is read too.
  const sense = (a: Attempt | null) => (a ? (2 * a.fit * foundOf(a.alignment, text)) / (a.fit + foundOf(a.alignment, text) || 1) : 0);
  // First the sheet with what may be its part in the shade, then everything in the photo.
  for (const see of [look.paper.wider && (() => lookOn(look.paper.wider!, rgba, w, h)), () => lookAtAll(rgba, w, h)]) {
    if (!see || tired() || (best && best.alignment.matches.length > 0.9 * text.chars.length)) continue;
    const all = see();
    if (!all.rough || writtenOutside(all, look) < 0.1) continue;
    still();
    const wide = both(all.rough, still, all);
    if (sense(wide) > sense(best) + CLEARLY) best = wide;
  }
  return best;
}

/** How much of the writing in the whole photo lies outside of what was taken for the sheet, 0 to 1. */
function writtenOutside(all: FirstLook, { paper: { inside: m, step } }: FirstLook): number {
  let out = 0, sum = 0;
  for (const b of all.rough!.list) {
    const [x, y] = [b.x0 + b.x1, b.y0 + b.y1].map((v) => Math.floor((v / 2) * (all.k / step)));
    sum += b.size;
    if (!m.d[Math.min(m.h - 1, y) * m.w + Math.min(m.w - 1, x)]) out += b.size;
  }
  return out / Math.max(1, sum);
}
