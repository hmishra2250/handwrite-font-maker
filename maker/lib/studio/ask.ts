import type { FontFormat, FontSpec, Letter, Project, Rhythm } from "../types";
import type { Step } from "../photo";

/** The bits of ink on a page, for changing by hand which of them belong to a letter. */
export type Bits = {
  /** The number of the bit at every pixel, 0 for paper. */
  map: Int16Array<ArrayBuffer>;
  /** The line of writing and the place of every bit; the bit with number n is at n - 1. */
  list: { line: number; box: [x0: number, y0: number, x1: number, y1: number] }[];
  /** Where each line of writing stands: height at the left and at the right end of the page. Null when unknown. */
  lines: ([number, number] | null)[];
  /** The bits every letter is made of, by letter id. */
  of: Record<string, number[]>;
  /** Font units per pixel, and the width of the pen in pixels. */
  scale: number;
  pen: number;
};
/** A page of writing as the app keeps it. */
export type Page = {
  id: string;
  kind: "photo" | "sheet";
  w: number;
  h: number;
  /** photo: the ink alone on a clear background, its edge where it is half see-through. sheet: the straightened page. */
  scan: Blob;
  bits?: Bits;
};
/** Something about the photo that a second try could do better. */
export type Advice = "blurry" | "small" | "faint" | "cut-off" | "crowded" | /** A printed sheet in poor light. */ "dark-sheet" | /** A PDF with more pages than could be used. */ "one-of-many";
export type PageRead = { page: Page; letters: Letter[]; rhythm?: Rhythm; advice: Advice[]; /** Characters of the lines on this page that could not be read. */ missing: string[]; /** The other printed sheets of the same file. */ more?: PageRead[] };
export type ReadProblem = "no-writing" | "other-text" | /** A text in letters that only the printed sheet can take in. */ "other-letters" | /** A part of the app could not be loaded. */ "offline" | "not-a-picture" | "heic" | "pdf-without-picture" | "too-small" | "corner-missing" | "unclear-sheet" | "empty-sheet";

/** A project on its way to the worker. Without `letters` it means the ones sent last, because copying hundreds of outlines takes time. */
export type Sent = Omit<Project, "letters"> & { letters?: Letter[] };
/** Everything the background worker can be asked, with its answer. */
export type Asks = {
  read: { ask: { file: Blob; lines: readonly string[]; page: string; /** Read it even if the page seems to say something else. */ anyway?: boolean }; answer: PageRead | { problem: ReadProblem } };
  /** `made` are all characters the font has. `suggested` are the letters made up in the person's style. `used` are the writings in use for each character. */
  font: { ask: { project: Sent; style?: FontSpec["style"]; format: FontFormat; /** Only these characters, for a quick look while something is being changed. */ text?: string; /** To be saved: rather none than one without the letters that were to be made up. */ whole?: boolean }; answer: { file: Uint8Array<ArrayBuffer>; made: string; suggested: Letter[]; used: Record<string, string[]> } };
  /** Several files at once: every weight and format in one archive, or a profile that puts the font on an iPhone. */
  pack: { ask: { project: Sent; kind: "family" | "iphone" }; answer: { file: Uint8Array<ArrayBuffer> } };
  /** Traces a letter again from other bits of ink. */
  retrace: { ask: { page: Page; letter: Letter; bits: number[] }; answer: Letter | null };
};
export type Kind = keyof Asks;
export type ToWorker = { [K in Kind]: { id: number; kind: K; ask: Asks[K]["ask"] } }[Kind];
export type FromWorker = { id: number; step: Step } | { id: number; answer: unknown } | { id: number; error: string };

/** The reason to stop a worker that has not shown a sign of life for a long time. */
export const STUCK = "stuck";
