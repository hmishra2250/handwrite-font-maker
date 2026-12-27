import { compileFamily, compileFont, iphoneProfile, level } from "../font";
import { buildSpec } from "../glyphs";
import { choose } from "../glyphs/choose";
import { readPhoto, type Step } from "../photo";
import { makeCutter, type Cutter } from "../photo/cut";
import { makeReader, READERS, together, type Reader } from "../photo/reader";
import { looksLikeSheet, readSheet } from "../sheet/read";
import { loadStyles, suggestLetters, type Styles } from "../suggest";
import type { Letter, Project } from "../types";
import type { Asks, FromWorker, Kind, ReadProblem, Sent, ToWorker } from "./ask";
import { openPicture, PictureProblem } from "./picture";
import { BASIC } from "./chars";
import { pageOf, sheetPageOf } from "./page";
import { retrace } from "./retrace";

const say = (m: FromWorker, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);
const load = async (file: string) => {
  const r = await fetch(new URL(file, self.location.origin));
  if (!r.ok) throw new Error(`Could not load ${file}`);
  return r.arrayBuffer();
};
/** Loads something once, on first use. After a failed try the next one starts afresh. */
const once = <T>(make: () => Promise<T>) => {
  let kept: Promise<T> | null = null;
  return () => (kept ??= make().catch((e) => ((kept = null), Promise.reject(e))));
};
const getReader = once<Reader>(async () => together((await Promise.all(READERS.map((f) => load(`/${f}`)))).map((b) => makeReader(b)))), getCutter = once<Cutter | null>(() => load("/cutter.bin").then(makeCutter)), getStyles = once<Styles>(() => load("/styles.bin").then(loadStyles));

const NOTHING: Letter[] = [];
let made: { key: string; letters: Letter[] } | null = null;
/** The characters the person has not written, made up in their style. Worked out again only when their letters change. */
async function madeUp({ letters, off = [] }: Project): Promise<Letter[]> {
  const real = letters.filter((l) => !off.includes(l.id)), has = new Set(real.map((l) => l.ch)), wanted = [...BASIC].filter((c) => !has.has(c));
  if (!wanted.length || !real.length) return NOTHING;
  const key = JSON.stringify([wanted, real.map((l) => [l.id, l.ink.length, l.ink[0]?.length, l.ink[0]?.[0]])]);
  if (made?.key !== key) made = { key, letters: suggestLetters(real, wanted, await getStyles()) };
  return made.letters;
}

const STYLES = ["Regular", "Light", "Bold"] as const;
let letters: Letter[] = [];
/** The project together with the letters made up for it. A font without them is still a font, so trouble there is no reason to stop. */
async function complete(sent: Sent): Promise<{ full: Project; suggested: Letter[] }> {
  const project: Project = { ...sent, letters: (letters = sent.letters ?? letters) }, suggested = project.settings.fill ? await madeUp(project).catch((e) => (console.error(e), [])) : [];
  if (whole?.from !== letters || whole.suggested !== suggested) whole = { from: letters, suggested, all: [...letters, ...suggested] };
  return { full: { ...project, letters: whole.all }, suggested };
}
let whole: { from: Letter[]; suggested: Letter[]; all: Letter[] } | null = null;

const SHEET: Record<string, ReadProblem> = { "corner-missing": "corner-missing", unclear: "unclear-sheet", empty: "empty-sheet" };

const work: { [K in Kind]: (ask: Asks[K]["ask"], step: (s: Step) => void) => Promise<Asks[K]["answer"]> } = {
  async read({ file, lines, page, anyway }, step) {
    try {
      const picture = await openPicture(file);
      step("paper");
      // The printed sheet says itself that it is one, so nobody has to choose what kind of photo this is.
      if (looksLikeSheet(picture.data, picture.w, picture.h)) {
        const sheet = readSheet(picture.data, picture.w, picture.h, page);
        if (sheet.ok) return step("tracing"), await sheetPageOf(sheet, page);
        if (SHEET[sheet.why]) return { problem: SHEET[sheet.why] };
      }
      // Without the cutting network a photo can still be read, only touching letters come out less clean.
      const [reader, cutter] = await Promise.all([getReader(), getCutter().catch(() => null)]), read = readPhoto(picture.data, picture.w, picture.h, lines, reader, page, step, anyway, cutter);
      return read.ok ? await pageOf(read, picture, page, lines) : { problem: read.why };
    } catch (e) {
      if (e instanceof PictureProblem) return { problem: e.why };
      throw e;
    }
  },
  async font({ project, style, format, text }) {
    const { full, suggested } = await complete(project), spec = buildSpec(full, style, text);
    return {
      file: await compileFont(spec, format), made: spec.glyphs.flatMap((g) => g.codes.map((c) => String.fromCodePoint(c))).join(""), suggested,
      used: Object.fromEntries([...choose(full).writings].map(([ch, all]) => [ch, all.map((w) => w.letter.id)])),
    };
  },
  async pack({ project, kind }) {
    const { full } = await complete(project), specs = STYLES.map((s) => buildSpec(full, s));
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
