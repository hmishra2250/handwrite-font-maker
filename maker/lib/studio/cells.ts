import type { Letter, Project } from "../types";
import { GROUPS, isBasic } from "./chars";
import type { Hand } from "./hand";
import type { Work } from "./store";

/** good: written by the person. check: written, but we are not sure we cut it out right. made-up: suggested in their style. none: not in the font. */
export type State = "good" | "check" | "made-up" | "none";
export type Cell = { ch: string; state: State; /** The writing people see first. */ letter?: Letter };

export const doubtful = (l: Letter, seen: string[]) => l.source !== "suggested" && l.sure < 1 && !seen.includes(l.id) && (l.sure < 0.5 || !!l.flags?.some((f) => f === "unsure" || f === "cut-off" || (f === "faint" && l.source === "sheet")));
/** Whether to ask the person about a writing. One they picked themselves is right. */
export const asks = ({ project, seen }: Work, l: Letter) => doubtful(l, seen) && project.main?.[l.ch] !== l.id;

/**
 * All writings of a character, the one in use first and those taken out at the end. `used` comes with the finished font;
 * until then, and right after a change, the person's own pick and then the surest one stand in for it.
 */
export const writingsOf = (p: Project, ch: string, used: string[] = []) => {
  const place = (l: Letter) => (p.off?.includes(l.id) ? 900 : p.main?.[ch] === l.id ? -1 : used.includes(l.id) ? used.indexOf(l.id) : 100 - l.sure);
  return p.letters.filter((l) => l.ch === ch).sort((a, b) => place(a) - place(b));
};

/** Every character of the font in the order people know, with how it is doing. */
export function cellsOf(work: Work, { used, suggested, made }: Hand): { name: string; cells: Cell[] }[] {
  const { project } = work, cell = (ch: string): Cell => {
    const letter = writingsOf(project, ch, used[ch]).find((l) => !project.off?.includes(l.id)) ?? suggested.find((l) => l.ch === ch);
    if (letter) return { ch, letter, state: letter.source === "suggested" ? "made-up" : asks(work, letter) ? "check" : "good" };
    // Signs such as + and & are drawn straight into the font. What is in it is not known until it is whole.
    return { ch, state: (made ? made.includes(ch) : project.settings.fill) ? "made-up" : "none" };
  };
  const more = [...new Set(project.letters.map((l) => l.ch))].filter((c) => !isBasic(c)).sort((a, b) => a.localeCompare(b));
  return [...GROUPS.map((g) => ({ name: g.name as string, cells: [...g.chars].map(cell) })), ...(more.length ? [{ name: "More that you wrote", cells: more.map(cell) }] : [])];
}
/** The characters to ask about. */
export const toCheck = (work: Work, h: Hand) => cellsOf(work, h).flatMap((g) => g.cells).filter((c) => c.state === "check");

/** "a", "a and b", "a, b and c" */
export const listed = (all: string[], and = "and") => (all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} ${and} ${all[all.length - 1]}`);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
