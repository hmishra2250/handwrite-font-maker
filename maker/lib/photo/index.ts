import type { Letter, Rhythm } from "../types";
import { lookWith, oneReads, onlyText, readText, type Alignment } from "./align";
import { attempt } from "./attempt";
import type { Cutter } from "./cut";
import { firstLook, lookAtAll, lookOn, type Frame } from "./frame";
import type { Pieces } from "./pieces";
import { times } from "./raster";
import { counted, type Reader } from "./reader";
import { trace } from "./trace";
import { turned, whichWay } from "./turn";
import { cutAnew } from "./words";

export type Step = "paper" | "ink" | "pieces" | "reading" | "matching" | "tracing";
export type PhotoRead =
  | { ok: false; why: "no-writing" | "other-text" | "other-letters"; frame?: Frame; turn: number }
  | { ok: true; letters: Letter[]; rhythm?: Rhythm; frame: Frame; pieces: Pieces; alignment: Alignment; scale: number; /** Quarters by which the photo had to be turned clockwise. */ turn: number };

/** Below this much fit the page says something else. On 54 test photos the right text had 0.42 or more and other texts 0.20 or less (tools/photo/other.ts). */
const FITS = 0.28;

/** Up to this share of a text may be characters the reader never learned, such as Greek or Russian ones. Any ink fits them, so nothing would tell a right page from a wrong one. */
const STRANGE = 0.3;
/** Whether a text is mostly in letters that can only be read from the printed sheet. */
export function strange(lines: readonly string[]): boolean {
  const { chars } = readText(lines);
  return chars.filter((c) => c.cls < 0).length > STRANGE * chars.length;
}

/** Reads a photo of handwriting whose text is known, unless the page says something else; `anyway` reads it all the same. Without a `cutter` letters that touch are parted less well. Everything happens here, on the device; nothing is sent anywhere. */
export function readPhoto(rgba: ArrayLike<number>, w: number, h: number, lines: readonly string[], eyes: Reader, page = "p1", step: (s: Step) => void = () => {}, anyway = false, cutter: Cutter | null = null): PhotoRead {
  if (!anyway && strange(lines)) return { ok: false, why: "other-letters", turn: 0 };
  const reader = counted(eyes);
  step("paper");
  const look = firstLook(rgba, w, h), way = whichWay(look, reader), text = readText(lines);
  const tryWay = (turn: number, say: (s: Step) => void, beat = 0, inner = false) => {
    const { data, back, ...size } = turned(rgba, w, h, turn), all = turn ? firstLook(data, size.w, size.h) : look, part = inner && all.paper.inner, seen = part ? lookOn(part, data, size.w, size.h) : all;
    // The other way up gets a single reading, and all of them only if that one is better already.
    if (beat && (attempt(data, size.w, size.h, seen, text, reader, say, "once")?.fit ?? 0) <= beat) return null;
    const read = attempt(data, size.w, size.h, seen, text, reader, say);
    if (!read) return null;
    read.frame.toPhoto = times(back, read.frame.toPhoto);
    return { ...read, turn };
  };
  let best = tryWay(way, step);
  // With next to nothing on what was taken for the sheet, that may be a shadow on the sheet, and too little to tell which way is up. All the writing there is may say something else.
  if ((best?.fit ?? 0) < FITS && (look.rough?.list.length ?? 0) < text.chars.length / 6) {
    const turn = whichWay(lookAtAll(rgba, w, h), reader), other = turn === way ? null : tryWay(turn, () => step("matching"));
    if (other && other.fit > (best?.fit ?? 0)) best = other;
  }
  // Writing that makes no sense may stand on its head. Joined-up writing can look like letters either way.
  if ((best?.fit ?? 0) < FITS) {
    // Or the sheet lies on something that has four straight edges too, such as a laptop. Or it lies so far aslant that the lines seem to run the other way.
    for (const [turn, inner] of [...(look.paper.inner ? [[way, true], [(way + 2) % 4, true]] : []), [(way + 2) % 4, false], ...(look.paper.corners ? [[(way + 1) % 4, false], [(way + 3) % 4, false]] : [])] as [number, boolean][]) {
      if ((best?.fit ?? 0) >= FITS) break;
      const other = tryWay(turn, () => step("matching"), best?.fit ?? 0, inner);
      // Nobody who says that it is the right text holds it upside down without reason.
      if (other && other.fit > (best?.fit ?? 0) + (anyway && best ? 0.05 : 0)) best = other;
    }
  }
  if (!best) return { ok: false, why: "no-writing", turn: way };
  const { frame, turn, fit } = best;
  if (!anyway && fit < FITS && !oneReads(best.alignment)) return { ok: false, why: "other-text", frame, turn };
  const { pieces, alignment } = cutter ? cutAnew(best.pieces, best.alignment, text, cutter, (p) => lookWith(p, reader, frame.pen, frame.size), frame.pen, frame.size) : { pieces: best.pieces, alignment: onlyText(best.alignment) };
  step("tracing");
  const traced = trace(frame, pieces, alignment, text, page, { w, h });
  return traced.letters.length ? { ok: true, ...traced, frame, pieces, alignment, turn } : { ok: false, why: "no-writing", frame, turn };
}
