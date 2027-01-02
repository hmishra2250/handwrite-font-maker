import { useSyncExternalStore } from "react";
import { freeName } from "../font/names";
import { DEFAULTS, type Letter, type Project, type Rhythm, type Settings } from "../types";
import type { Page, PageRead } from "./ask";
import { deleted, fetchWork, hear, holdOn, isLoose, jot, keep, shelf, tell } from "./shelf";

/** One font in the making, with the pages it came from. This is what is saved. */
export type Work = { project: Project; pages: Page[]; /** What is typed in the box. */ text: string; /** Letter ids the person has looked at and approved. */ seen: string[]; changed: number; /** Made from our example photo. A photo of one's own does not go into it. */ example?: true };
export type State = { work: Work | null; saved: "saved" | "saving" | "not-saved" | /** Deleted in another tab. */ "gone"; canUndo: boolean; canRedo: boolean };

export const HELLO = "Hello! This is my own handwriting.";
let state: State = { work: null, saved: "saved", canUndo: false, canRedo: false };
const listeners = new Set<() => void>(), past: Work[] = [], undone: Work[] = [];
let timer: ReturnType<typeof setTimeout> | undefined, lastTouch = "";

const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
/** The part of the state a component needs. `pick` must give back the same object while nothing has changed. */
export const useStudio = <T,>(pick: (s: State) => T): T => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => pick(state), () => pick(state));
export const now = () => state;
/** Calls back after every change, outside React. */
export const follow = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** Typing and sliders wait for a pause. Everything else is saved at once: Safari saves nothing any more when a page is left. */
const save = (wait = false) => {
  clearTimeout(timer);
  set({ saved: "saving" });
  if (wait) timer = setTimeout(saveNow, 600);
  else void saveNow();
};
/** Saves at once what is still waiting to be saved. */
async function saveNow() {
  clearTimeout(timer);
  const { work } = state;
  if (!work || state.saved !== "saving") return;
  const ok = await keep(work);
  if (ok) tell(work.project.id);
  if (state.work === work) set({ saved: ok ? "saved" : "not-saved" });
}
/** Tabs with the same font take over what changes in one of them, so that no tab saves an older state over a newer one. */
if (typeof window !== "undefined") {
  hear(async (id, gone) => {
    if (gone) return void (id === state.work?.project.id && (clearTimeout(timer), set({ saved: "gone" })));
    const theirs = id === state.work?.project.id ? await fetchWork(id) : undefined;
    if (!theirs || theirs.project.id !== state.work?.project.id) return;
    // Brought back just as it is here.
    if (theirs.changed === state.work.changed && state.saved === "gone") return set({ saved: "saved" });
    if (theirs.changed <= state.work.changed) return;
    // What was still waiting here is older.
    state = { ...state, saved: "saved" };
    openWork(theirs);
  });
  // A page that is closed, reloaded or put away must not take the last change with it.
  const leave = () => {
    if (state.work && state.saved === "saving") jot(state.work);
    void saveNow();
  };
  document.addEventListener("visibilitychange", () => (document.hidden ? leave() : again()));
  window.addEventListener("pagehide", leave);
  // Back from the cache of the browser: what was being saved when the page was left may not have arrived.
  const again = () => void (state.work && isLoose(state.work.project.id) && save());
  window.addEventListener("pageshow", (e) => e.persisted && state.work && (state.saved === "saving" || state.saved === "not-saved") && save());
}
/**
 * Makes a change that can be undone and saves it. Changes with the same `what` in a row, such as moving one slider,
 * count as one step.
 */
function change(what: string, go: (w: Work) => Work, wait = false) {
  const { work } = state;
  if (!work) return;
  const next = go(work);
  if (next === work) return;
  if (what && what !== lastTouch) {
    past.push(work);
    if (past.length > 60) past.shift();
  }
  if (what) undone.length = 0;
  lastTouch = what;
  set({ work: { ...next, changed: Date.now() }, canUndo: past.length > 0, canRedo: undone.length > 0 });
  save(wait);
}
function step(from: Work[], to: Work[]) {
  const next = from.pop();
  if (!next || !state.work) return;
  to.push(state.work);
  lastTouch = "";
  // What is typed is not part of undo here: the text box has its own.
  set({ work: { ...next, text: state.work.text, changed: Date.now() }, canUndo: past.length > 0, canRedo: undone.length > 0 });
  save();
}
export const undo = () => step(past, undone);
export const redo = () => step(undone, past);

export const newId = () => crypto.randomUUID?.() ?? `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const newWork = (name = "My handwriting"): Work => ({ project: { v: 1, id: newId(), name, letters: [], settings: DEFAULTS }, pages: [], text: HELLO, seen: [], changed: Date.now() });
/** Saves the open font again after it was deleted in another tab. */
export const saveAgain = () => void (state.work && save());
export function openWork(work: Work | null) {
  void saveNow();
  past.length = undone.length = 0;
  lastTouch = "";
  set({ work, saved: work && isLoose(work.project.id) ? "not-saved" : "saved", canUndo: false, canRedo: false });
}
/** Opens a font that is not saved here yet. One with a name that is taken gets a number, because on a computer the two would replace each other. */
export async function startWork(work: Work) {
  // One that comes from a backup keeps its time, so that the same file opened again is known to be the same.
  openWork({ ...work, changed: work.changed || Date.now() });
  deleted.delete(work.project.id);
  save();
  holdOn();
  const { id, name } = work.project, free = freeName(name, (await shelf()).filter((w) => w.project.id !== id).map((w) => w.project.name));
  const { work: open } = state;
  if (free === name || open?.project.id !== id || open.project.name !== name) return;
  set({ work: { ...open, project: { ...open.project, name: free } } });
  save();
}

const project = (what: string, go: (p: Project) => Project, wait = false) => change(what, (w) => {
  const p = go(w.project);
  return p === w.project ? w : { ...w, project: p };
}, wait);
const join = (a?: Rhythm, b?: Rhythm): Rhythm | undefined => (a && b ? { pairs: [...a.pairs, ...b.pairs], word: Math.round((a.word * a.pairs.length + b.word * b.pairs.length) / (a.pairs.length + b.pairs.length || 1)) } : a ?? b);

const joined = (w: Work, read: PageRead): Work => ({ ...w, pages: [...w.pages, read.page], project: { ...w.project, letters: [...w.project.letters, ...read.letters], rhythm: join(w.project.rhythm, read.rhythm) } });

/** Puts something into the open font, or starts a new font with it. The start cannot be undone, as there was nothing before it. */
function put(what: string, go: (w: Work) => Work) {
  if (state.work) return change(what, go);
  void startWork(go(newWork()));
  lastTouch = what;
}
/** Adds what was read from a page. The example photo and a page of one's own never meet in one font. */
export const addPage = (read: PageRead, example = false) => {
  if (state.work && (example || state.work.example)) openWork(null);
  if (example) {
    void startWork(joined({ ...newWork("Example handwriting"), text: "Hello! This is an example of a handwriting.", example: true }, read));
    lastTouch = `page ${read.page.id}`;
  } else put(`page ${read.page.id}`, (w) => joined(w, read));
};
/** Adds letters written on screen, `instead` of earlier ones with these ids. All letters of one `sitting` are undone together. */
export const addLetters = (letters: Letter[], sitting = letters[0].id, instead: string[] = []) => put(`letters ${sitting}`, (w) => {
  const { project: p } = w;
  // What someone has just written is what they want to see.
  return { ...w, project: { ...p, letters: [...p.letters.filter((l) => !instead.includes(l.id)), ...letters], main: { ...p.main, ...Object.fromEntries(letters.map((l) => [l.ch, l.id])) } } };
});
/** Takes back a letter of this sitting. */
export const dropLetter = (id: string, sitting: string) => change(`letters ${sitting}`, (w) => ({ ...w, project: { ...w.project, letters: w.project.letters.filter((l) => l.id !== id), main: without(w.project.main, [id]) } }));
const without = (main: Project["main"], ids: string[]) => Object.fromEntries(Object.entries(main ?? {}).filter(([, v]) => !ids.includes(v)));
/** What someone has mended, tuned or confirmed stays in use: a writing from a later page does not take its place. */
const settled = (p: Project, all: Letter[]): Project => ({ ...p, main: { ...Object.fromEntries(all.map((l) => [l.ch, l.id])), ...p.main } });
export const replaceLetter = (l: Letter, what = `letter ${l.id}`, wait = false) => project(what, (p) => ({ ...p, letters: p.letters.map((q) => (q.id === l.id ? l : q)), main: { ...p.main, [l.ch]: l.id } }), wait);
export const putFirst = (ch: string, letter: string) => project(`main ${ch} ${letter}`, (p) => ({ ...p, main: { ...p.main, [ch]: letter }, off: p.off?.filter((i) => i !== letter) }));
export const leaveOut = (ids: string[]) => project(`off ${ids}`, (p) => ({ ...p, off: [...new Set([...(p.off ?? []), ...ids])], main: without(p.main, ids) }));
export const bringBack = (ids: string[]) => project(`on ${ids}`, (p) => ({ ...p, off: p.off?.filter((i) => !ids.includes(i)) }));
/** Remembers which bits of ink on a page a letter is made of. */
export const setBits = (page: string, letter: string, bits: number[]) => change(`bits ${letter}`, (w) => ({ ...w, pages: w.pages.map((p) => (p.id === page && p.bits ? { ...p, bits: { ...p.bits, of: { ...p.bits.of, [letter]: bits } } } : p)) }));
/** Letters the person has said are right count as certain, so that no other writing takes their place later. */
export const approve = (ids: string[]) => change(`seen ${ids}`, (w) => ({ ...w, seen: [...new Set([...w.seen, ...ids])], project: settled({ ...w.project, letters: w.project.letters.map((l) => (ids.includes(l.id) ? { ...l, sure: 1 } : l)) }, w.project.letters.filter((l) => ids.includes(l.id))) }));
export const adjust = (s: Partial<Settings>) => project(`settings ${Object.keys(s).join()}`, (p) => ({ ...p, settings: { ...p.settings, ...s } }), true);
export const rename = (name: string) => project("name", (p) => ({ ...p, name }), true);
export const sign = (author: string) => project("author", (p) => ({ ...p, author: author || undefined }), true);
export const type = (text: string) => change("", (w) => (w.text === text ? w : { ...w, text }), true);
