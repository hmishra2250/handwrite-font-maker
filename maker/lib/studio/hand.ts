import type { Letter, Project } from "../types";
import { BASIC } from "./chars";
import { ask, pack } from "./client";
import { follow, now } from "./store";
import { shared } from "./tiny";

/** The person's font as it is right now, loaded into the page. */
export type Hand = {
  /** The project and font-affecting revision requested by the current editor. */
  projectId: string;
  generation: number;
  /** Zero until the current generation's whole font has loaded. */
  fullGeneration: number;
  /** The name of the whole font in the page. */
  family: string;
  /** A newer one with only the characters on the paper, while something is being changed. It goes in front of the whole one. */
  quick: string;
  /** All characters it has. Empty until the whole font is there. */
  made: string;
  /** Letters made up in the person's style. */
  suggested: Letter[];
  /** The writings in use for every character, the first one first. */
  used: Record<string, string[]>;
  busy: boolean;
  broken: boolean;
};
const NONE: Hand = { projectId: "", generation: 0, fullGeneration: 0, family: "", quick: "", made: "", suggested: [], used: {}, busy: false, broken: false };
export const hand = shared<Hand>(NONE);
/** A card may use only the current project's completed whole font. */
export const readyForCard = (h: Hand, projectId: string): boolean => !!projectId && h.projectId === projectId && h.generation > 0 && h.fullGeneration === h.generation && !!h.family && !h.quick && !h.busy && !h.broken;
/** The fonts to show text in, for CSS and for a canvas. Characters that are in none of the person's come in the type of the site. */
export const fontsOf = ({ quick, family }: Hand) => `${quick && `"${quick}", `}"${family}", "Alegreya Sans", sans-serif`;

let last: Project | null = null, dirty = false, running = false, count = 0, generation = 0, quiet: ReturnType<typeof setTimeout> | undefined;
let whole: FontFace | null = null, sketch: FontFace | null = null;
/** `quick`: only the characters needed on the page, because the whole font takes a while. That one follows when things calm down. */
let next: { project: Project; quick: boolean; generation: number } | null = null;
const current = (project: Project, requested: number) => last?.id === project.id && requested === generation;

async function run() {
  if (running) return;
  running = true;
  while (next) {
    // In front of a whole font, a quick one needs the text on the paper. On its own it needs the letters in the panel as well.
    const { project, quick, generation: requested } = next, front = quick && !!hand.get().family, text = quick ? `${front ? "" : BASIC}${now().work?.text ?? ""}` : undefined;
    next = null;
    if (!current(project, requested)) continue;
    hand.set({ ...hand.get(), busy: true });
    try {
      const made = await ask("font", { project: { ...pack(project), name: "Preview" }, format: "otf", text });
      if (!current(project, requested)) continue;
      const name = `hand${++count}`, fresh = new FontFace(name, made.file, { display: "block" });
      await fresh.load();
      if (!current(project, requested)) continue;
      document.fonts.add(fresh);
      // The last whole font stays behind the quick one, for letters that were not on the paper when that was made.
      const gone = front ? [sketch] : [sketch, whole], { suggested, used } = made;
      sketch = front ? fresh : null;
      if (!front) whole = fresh;
      hand.set({ ...hand.get(), suggested, used, broken: false, ...(front ? { quick: name } : { family: name, quick: "", made: quick ? "" : made.made, fullGeneration: quick ? 0 : requested }) });
      // The page needs a moment to change over.
      setTimeout(() => gone.forEach((f) => f && document.fonts.delete(f)), 500);
      if (front) later(requested);
      else if (quick) next ??= { project, quick: false, generation: requested };
      else if (!next) dirty = false;
    } catch (e) {
      if (!current(project, requested)) continue;
      console.error(e);
      hand.set({ ...hand.get(), broken: true });
      dirty = false;
    }
  }
  running = false;
  hand.set({ ...hand.get(), busy: false });
}
function later(requested: number) {
  clearTimeout(quiet);
  quiet = setTimeout(() => {
    if (!last || !dirty || requested !== generation) return;
    next = { project: last, quick: false, generation: requested };
    void run();
  }, 350);
}

/** Keeps the loaded font up to date with every change to the open project. */
follow(() => {
  const project = now().work?.project ?? null;
  if (project === last) return;
  // The name does not change how it looks.
  const nothing = !!project && project.id === last?.id && project.letters === last.letters && project.main === last.main && project.off === last.off && project.rhythm === last.rhythm && project.settings === last.settings;
  const switched = project?.id !== last?.id;
  last = project;
  if (nothing) return;
  generation++;
  clearTimeout(quiet);
  next = null;
  if (switched || !project?.letters.length) {
    [whole, sketch].forEach((f) => f && document.fonts.delete(f));
    whole = sketch = null;
    hand.set({ ...NONE, projectId: project?.id ?? "", generation, busy: !!project?.letters.length });
  } else hand.set({ ...hand.get(), generation, fullGeneration: 0, broken: false, busy: true });
  dirty = !!project?.letters.length;
  if (!dirty || !project) return;
  next = { project, quick: true, generation };
  void run();
});
