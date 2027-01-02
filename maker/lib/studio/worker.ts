import { compileFamily, compileFont, iphoneProfile, level } from "../font";
import { buildSpec } from "../glyphs";
import { choose } from "../glyphs/choose";
import { readPhoto, type Step } from "../photo";
import { makeCutter, type Cutter } from "../photo/cut";
import { makeReader, READERS, together, type Reader } from "../photo/reader";
import { looksLikeSheet, readSheet } from "../sheet/read";
import { loadStyles, suggestLetters, type Styles } from "../suggest";
import type { Letter, Project } from "../types";
import type { Asks, FromWorker, Kind, PageRead, ReadProblem, Sent, ToWorker } from "./ask";
import { openPicture, PictureProblem, picturesIn } from "./picture";
import { BASIC } from "./chars";
import { pageOf, sheetPageOf } from "./page";
import { retrace } from "./retrace";

const say = (m: FromWorker, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);
/** A part of the app that could not be loaded, which is no fault of the photo. */
class NotLoaded extends Error {}
const KEPT = "reader";
/**
 * Loads a file the reader needs. A copy is kept, because this worker is started anew when a reading is stopped, and that
 * has to work without the internet too.
 */
const load = async (file: string, seconds?: number) => {
  const url = new URL(file, self.location.origin).href, kept = () => globalThis.caches?.open(KEPT).catch(() => undefined);
  try {
    const r = await fetch(url, seconds ? { signal: AbortSignal.timeout?.(seconds * 1000) } : undefined);
    // Some servers answer with their start page when a file is missing.
    if (!r.ok || r.headers.get("content-type")?.includes("html")) throw new Error(`No ${file}`);
    const copy = r.clone();
    void kept()?.then((c) => c?.put(url, copy)).catch(() => {});
    return await r.arrayBuffer();
  } catch {
    const old = await (await kept())?.match(url).catch(() => undefined);
    if (old) return old.arrayBuffer();
    throw new NotLoaded(`Could not load ${file}`);
  }
};
/** Loads something once, on first use. After a failed try the next one starts afresh. */
const once = <T>(make: () => Promise<T>) => {
  let kept: Promise<T> | null = null;
  return () => (kept ??= make().catch((e) => ((kept = null), Promise.reject(e))));
};
const getReader = once<Reader>(async () => together((await Promise.all(READERS.map((f) => load(`/${f}`)))).map((b) => makeReader(b)))), getCutter = once<Cutter>(async () => makeCutter(await load("/cutter.bin")) ?? Promise.reject(new NotLoaded("The cutter is damaged"))), getStyles = once<Styles>(() => load("/styles.bin", 30).then(loadStyles));

const NOTHING: Letter[] = [];
let made: { key: string; letters: Letter[] } | null = null;
/** The characters the person has not written, made up in their style. Worked out again only when their letters change. */
async function madeUp({ letters, off = [] }: Project): Promise<Letter[]> {
  const real = letters.filter((l) => !off.includes(l.id)), has = new Set(real.map((l) => l.ch)), wanted = [...BASIC].filter((c) => !has.has(c));
  if (!wanted.length || !real.length) return NOTHING;
  const key = JSON.stringify([wanted, real.map((l) => [l.id, l.sure, l.flags, l.ink.length, l.ink[0]?.length, l.ink[0]?.[0]])]);
  if (made?.key !== key) made = { key, letters: suggestLetters(real, wanted, await getStyles()) };
  return made.letters;
}

const STYLES = ["Regular", "Light", "Bold"] as const;
let letters: Letter[] = [];
/** The project together with the letters made up for it. A font without them is still a font, so trouble there is no reason to stop. */
async function complete(sent: Sent, strict = false): Promise<{ full: Project; suggested: Letter[] }> {
  const project: Project = { ...sent, letters: (letters = sent.letters ?? letters) }, suggested = project.settings.fill ? await madeUp(project).catch((e) => { if (strict && e instanceof NotLoaded) throw e; console.error(e); return NOTHING; }) : NOTHING;
  if (joined?.from !== letters || joined.suggested !== suggested) joined = { from: letters, suggested, all: [...letters, ...suggested] };
  return { full: { ...project, letters: joined.all }, suggested };
}
let joined: { from: Letter[]; suggested: Letter[]; all: Letter[] } | null = null;

const SHEET: Record<string, ReadProblem> = { "corner-missing": "corner-missing", unclear: "unclear-sheet", empty: "empty-sheet" };

const work: { [K in Kind]: (ask: Asks[K]["ask"], step: (s: Step) => void) => Promise<Asks[K]["answer"]> } = {
  async read({ file, lines, page, anyway }, step) {
    try {
      const { all, main } = await picturesIn(file), sheets: PageRead[] = [];
      let problem: ReadProblem | undefined, picture = null;
      for (const [i, one] of all.entries()) {
        // A scan of both printed sheets is often one file. Of other pages only the main one is read, as we know the text of one.
        const open = await openPicture(one).catch((e) => { if (one === main) throw e; return null; }), id = i ? `${page}-${i + 1}` : page;
        if (!open) continue;
        step("paper");
        // The printed sheet says itself that it is one, so nobody has to choose what kind of photo this is.
        if (looksLikeSheet(open.data, open.w, open.h)) {
          const sheet = readSheet(open.data, open.w, open.h, id);
          if (sheet.ok) {
            const made = await sheetPageOf(sheet, id);
            if ("problem" in made) problem ??= made.problem;
            else sheets.push(made);
            step("tracing");
            continue;
          }
          if (SHEET[sheet.why]) { problem ??= SHEET[sheet.why]; continue; }
        }
        if (one === main) picture = open;
      }
      if (sheets.length) return { ...sheets[0], more: sheets.slice(1), advice: [...sheets.flatMap((s) => s.advice), ...(sheets.length < all.length ? ["one-of-many" as const] : [])] };
      if (problem) return { problem };
      if (!picture) throw new PictureProblem("not-a-picture");
      const [reader, cutter] = await Promise.all([getReader(), getCutter()]), read = readPhoto(picture.data, picture.w, picture.h, lines, reader, page, step, anyway, cutter);
      if (!read.ok) return { problem: read.why };
      const made = await pageOf(read, picture, page, lines);
      return all.length > 1 ? { ...made, advice: ["one-of-many", ...made.advice] } : made;
    } catch (e) {
      if (e instanceof PictureProblem) return { problem: e.why };
      if (e instanceof NotLoaded) return { problem: "offline" };
      throw e;
    }
  },
  async font({ project, style, format, text, whole }) {
    const { full, suggested } = await complete(project, whole), spec = buildSpec(full, style, text);
    return {
      file: await compileFont(spec, format), made: spec.glyphs.flatMap((g) => g.codes.map((c) => String.fromCodePoint(c))).join(""), suggested,
      used: Object.fromEntries([...choose(full).writings].map(([ch, all]) => [ch, all.map((w) => w.letter.id)])),
    };
  },
  async pack({ project, kind }) {
    const { full } = await complete(project, true), specs = STYLES.map((s) => buildSpec(full, s));
    if (kind === "family") return { file: await compileFamily(specs, ["ttf", "otf", "woff2"]) };
    return { file: iphoneProfile(await Promise.all(level(specs).map((s) => compileFont(s, "ttf"))), project.name) };
  },
  retrace: ({ page, letter, bits }) => retrace(page, letter, bits),
};

self.onmessage = async ({ data }: MessageEvent<ToWorker>) => {
  try {
    const answer = await (work[data.kind] as (a: unknown, s: (s: Step) => void) => Promise<unknown>)(data.ask, (step) => say({ id: data.id, step }));
    say({ id: data.id, answer });
  } catch (e) {
    say({ id: data.id, error: e instanceof Error ? e.message : String(e) });
  }
};
// Everything right away, so that the internet can be switched off afterwards.
void Promise.all([getReader(), getCutter(), getStyles()]).catch(() => {});
