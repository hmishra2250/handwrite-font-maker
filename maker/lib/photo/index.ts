import type { Letter, Rhythm } from "../types";
import { lookWith, oneReads, onlyText, readText, type Alignment } from "./align";
import { attempt } from "./attempt";
import type { Cutter } from "./cut";
import { firstLook, type Frame } from "./frame";
import type { Pieces } from "./pieces";
import { times } from "./raster";
import type { Reader } from "./reader";
import { trace } from "./trace";
import { turned, whichWay } from "./turn";
import { cutAnew } from "./words";

export type Step = "paper" | "ink" | "pieces" | "reading" | "matching" | "tracing";
export type PhotoRead =
  | { ok: false; why: "no-writing" | "other-text"; frame?: Frame; turn: number }
  | { ok: true; letters: Letter[]; rhythm?: Rhythm; frame: Frame; pieces: Pieces; alignment: Alignment; scale: number; /** Quarters by which the photo had to be turned clockwise. */ turn: number };

/** Below this much fit the page says something else. On 54 test photos the right text had 0.42 or more and other texts 0.20 or less (tools/photo/other.ts). */
const FITS = 0.28;

/** Reads a photo of handwriting whose text is known, unless the page says something else; `anyway` reads it all the same. Without a `cutter` letters that touch are parted less well. Everything happens here, on the device; nothing is sent anywhere. */
export function readPhoto(rgba: ArrayLike<number>, w: number, h: number, lines: readonly string[], reader: Reader, page = "p1", step: (s: Step) => void = () => {}, anyway = false, cutter: Cutter | null = null): PhotoRead {
  step("paper");
  const look = firstLook(rgba, w, h), way = whichWay(look, reader), text = readText(lines);
  const tryWay = (turn: number, say: (s: Step) => void, beat = 0) => {
    const { data, back, ...size } = turned(rgba, w, h, turn), seen = turn ? firstLook(data, size.w, size.h) : look;
    // The other way up gets a single reading, and all of them only if that one is better already.
    if (beat && (attempt(data, size.w, size.h, seen, text, reader, say, "once")?.fit ?? 0) <= beat) return null;
    const read = attempt(data, size.w, size.h, seen, text, reader, say);
    if (!read) return null;
    read.frame.toPhoto = times(back, read.frame.toPhoto);
    return { ...read, turn };
  };
  let best = tryWay(way, step);
  // Writing that makes no sense may stand on its head. Joined-up writing can look like letters either way.
  if ((best?.fit ?? 0) < FITS) {
    const other = tryWay((way + 2) % 4, () => step("matching"), best?.fit ?? 0);
    if (other && other.fit > (best?.fit ?? 0)) best = other;
  }
  if (!best) return { ok: false, why: "no-writing", turn: way };
  const { frame, turn, fit } = best;
  if (!anyway && fit < FITS && !oneReads(best.alignment)) return { ok: false, why: "other-text", frame, turn };
  const { pieces, alignment } = cutter ? cutAnew(best.pieces, best.alignment, text, cutter, (p) => lookWith(p, reader, frame.pen, frame.size), frame.pen, frame.size) : { pieces: best.pieces, alignment: onlyText(best.alignment) };
  step("tracing");
  const traced = trace(frame, pieces, alignment, text, page, { w, h });
  return traced.letters.length ? { ok: true, ...traced, frame, pieces, alignment, turn } : { ok: false, why: "no-writing", frame, turn };
}
