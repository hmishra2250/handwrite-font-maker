import { COPY_LINES } from "../lines";
import type { Step } from "../photo";
import type { Letter } from "../types";
import type { Advice, ReadProblem } from "./ask";
import { ask } from "./client";
import { hand } from "./hand";
import { addPage, now } from "./store";
import { shared } from "./tiny";

/** The photo that is being read, or that needs something from the visitor. */
export type Reading = {
  file: Blob;
  url: string;
  /** What the page should say. */
  lines: readonly string[];
  /** `font`: the letters are found and the font is being made from them. */
  step: Step | "opening" | "font";
  /** What was found, to look at in the meantime. */
  letters?: Letter[];
  /** `own-text`: nothing is wrong, but we do not know yet what the page says. */
  problem?: ReadProblem | "failed" | "too-long" | "own-text";
};
export const reading = shared<Reading | null>(null);
/** What came of the last photo and the font it went into, for a line about it in the app. */
export const outcome = shared<{ work: string; missing: string[]; advice: Advice[] } | null>(null);

const TYPED = "typed";
/** What someone has typed about their page, until it was read: going back or reloading must not cost them the typing. It is gone with the tab. */
export const draft = {
  get(): string {
    try { return sessionStorage.getItem(TYPED) ?? ""; } catch { return ""; }
  },
  set(text: string) {
    try { if (text) sessionStorage.setItem(TYPED, text); else sessionStorage.removeItem(TYPED); } catch { /* Not allowed in some private windows. */ }
  },
};

let turn = 0, job: AbortController | null = null;
/** The only photo at work from now on. The one before it is dropped. */
function begin(file: Blob, more: Partial<Reading> = {}): Reading {
  const before = reading.get(), url = before?.file === file ? before.url : URL.createObjectURL(file), at: Reading = { file, url, lines: COPY_LINES, step: "opening", ...more };
  turn++;
  job?.abort();
  if (before && before.url !== url) URL.revokeObjectURL(before.url);
  reading.set(at);
  return at;
}
/** Shows a photo of a page with a text of its own, for the visitor to type what it says. */
export const askText = (file: Blob) => void begin(file, { problem: "own-text" });

/** So many seconds for a single step mean that no answer will come. A slow phone needs about ten for the whole photo. */
export const PATIENCE = 120;

/** Reads a photo of writing and adds its letters to the open font, or starts a new font with them. */
export async function readFile(file: Blob, lines: readonly string[] = COPY_LINES, anyway = false): Promise<boolean> {
  const at = begin(file, { lines }), mine = turn, { signal } = (job = new AbortController());
  // Seconds are counted one by one, because the clock goes on while a phone is locked and the reading does not.
  let waited = 0;
  const watch = setInterval(() => {
    if (mine !== turn) return clearInterval(watch);
    if (++waited < PATIENCE) return;
    clearInterval(watch);
    turn++;
    job?.abort();
    reading.set({ ...at, problem: "too-long" });
  }, 1000);
  try {
    const page = `p${(now().work?.pages.length ?? 0) + 1}${Math.random().toString(36).slice(2, 5)}`;
    const read = await ask("read", { file, lines, page, anyway }, (step) => {
      waited = 0;
      if (mine === turn) reading.set({ ...at, step });
    }, signal);
    clearInterval(watch);
    if (mine !== turn) return false;
    if ("problem" in read) {
      reading.set({ ...at, problem: read.problem });
      return false;
    }
    const old = hand.get().family;
    if (lines !== COPY_LINES) draft.set("");
    addPage(read);
    outcome.set({ work: now().work!.project.id, missing: read.missing, advice: read.advice });
    // The app opens when everything is there: not first with letters in another typeface and a moment later with the right ones.
    reading.set({ ...at, step: "font", letters: read.letters });
    await hand.until((h) => h.family !== old || !h.busy);
    if (mine === turn) stopReading();
    return true;
  } catch (e) {
    clearInterval(watch);
    if (mine !== turn) return false;
    console.error(e);
    reading.set({ ...at, problem: "failed" });
    return false;
  }
}
export function stopReading() {
  turn++;
  job?.abort();
  const r = reading.get();
  if (r) URL.revokeObjectURL(r.url);
  reading.set(null);
}
