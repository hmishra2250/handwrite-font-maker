import { choose } from "@/lib/glyphs/choose";
import { MOST, type Alignment, type Text } from "@/lib/photo/align";
import { trace } from "@/lib/photo/trace";
import { doubtful } from "@/lib/studio/cells";
import { DEFAULTS } from "@/lib/types";
import type { Page, Prepared, Truth } from "./load";
import { holds, isRight, ownerOf, paths } from "./owner";

/** Below this a letter counts as doubtful in the quick rule. */
export const DOUBT = 0.3;

/** What the visitor gets, by the app's own rules: the first writing of each character, and whether the app asks to look at it. */
export function judgeApp(page: Page, { p }: Prepared, a: Alignment, text: Text, right: boolean[], chars: Set<string>) {
  // One height for the edge everywhere is close enough here; the app follows the darkness of the pen.
  const edge = { w: page.ink.w, h: page.ink.h, d: new Float32Array(page.ink.d.length).fill(0.5 * page.full) };
  const { letters } = trace({ ...page, edge, noise: 0 }, p, a, text, "p1", page.photo), { writings } = choose({ v: 1, id: "", name: "", letters, settings: DEFAULTS });
  const picks = new Map<string, number>();
  let got = 0, silent = 0, asks = 0, turns = 0, off = 0, bad = "";
  for (const c of chars) {
    for (const { letter } of writings.get(c)?.slice(1) ?? []) turns++, (off += right[Number(letter.id.slice(3))] ? 0 : 1);
    const first = writings.get(c)?.[0].letter, flag = !first || doubtful(first, []);
    if (flag) asks++;
    if (first) picks.set(c, Number(first.id.slice(3)));
    if (first && right[Number(first.id.slice(3))]) got++;
    else {
      bad += c + (flag ? "~" : "!") + " ";
      if (!flag) silent++;
    }
  }
  return { got, silent, asks, turns, off, bad, letters, picks };
}
/** Compares what was found with what was written. */
export function judge({ p, g, toPhoto, pen }: Prepared, a: Alignment, truth: Truth) {
  const o = ownerOf(p, paths(truth, toPhoto), pen), missed: string[] = [], wrong: string[] = [], right = a.matches.map(() => false);
  // Letters that some run of pieces gives whole: no reader can do better than this. Says nothing once the pieces were cut anew.
  const whole = g.slot.length !== p.list.length * MOST ? 0 : truth.letters.filter((_, l) => [...o.on[l].keys()].some((i) => {
    for (let k = Math.max(1, i - MOST + 1); k <= i; k++) for (let m = i - k + 1; m <= MOST; m++) if (g.slot[(k - 1) * MOST + m - 1] >= 0 && isRight(holds(o, p, l, Array.from({ length: m }, (_, j) => k + j)))) return true;
    return false;
  })).length;
  const taken = new Set<number>();
  truth.letters.forEach((t, l) => {
    const i = a.matches.findIndex((m, i) => m.ch === t.ch && !taken.has(i) && isRight(holds(o, p, l, m.pieces)));
    if (i < 0) missed.push(t.ch);
    else taken.add(i), (right[i] = true);
  });
  a.matches.forEach((m, i) => !right[i] && wrong.push(m.ch));
  // What the visitor gets: for each character the sample that looks best.
  const chars = new Set(truth.letters.map((l) => l.ch)), sure = (m: (typeof a.matches)[0]) => m.chance * (0.4 + 0.6 * m.place);
  let got = 0, bad = "", seen = 0, flagged = 0;
  for (const c of chars) {
    const mine = a.matches.map((m, i) => ({ m, i })).filter(({ m }) => m.ch === c).sort((x, y) => sure(y.m) - sure(x.m))[0];
    const flag = !mine || sure(mine.m) < DOUBT;
    if (flag) flagged++;
    if (mine && right[mine.i]) got++;
    else {
      bad += c + (flag ? "~" : "!") + " ";
      if (!flag) seen++;
    }
  }
  return { right, missed, whole, got, bad, seen, flagged, chars };
}
