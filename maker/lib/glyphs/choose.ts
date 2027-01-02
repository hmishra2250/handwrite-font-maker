import { median } from "../pen/geom";
import type { Flag, Project, Settings } from "../types";
import { likeness, look } from "./look";
import { measure, topped, type Writing } from "./measure";
import { memo } from "./memo";
import { linesOf, neaten, neatenAbove, type Lines } from "./neat";

/** How much each flag counts against a writing. "unsure" adds nothing to a low `sure`. */
const DOUBT: Record<Flag, number> = { "cut-off": 0.6, touching: 0.3, faint: 0.2, unsure: 0 };
/**
 * What it takes for a writing that nobody has checked to take turns with the first one: at least this sure and this
 * alike, with no more doubt, and at most 2^HIGHER times as tall. On 54 test photos these let 946 of 2,200 writings
 * through and not one wrong one. When less sure ones get in, so do wrong ones.
 */
const SURE = 0.99, ALIKE = 0.7, DOUBTFUL = 0.6, HIGHER = 0.5;
/** How much more certain a writing must be to win against another one with this much less doubt. */
const AGAINST = 3;
const MOST = 4;
const looks = memo<Float64Array>(1500), choices = memo<Chosen>(4);
const lookOf = (w: Writing) => looks(w.key, () => look(w.ink));
/** 1 for two writings of the same shape. A letter much narrower than its namesake has probably lost a part. */
export function alike(a: Writing, b: Writing): number {
  const narrower = Math.abs(Math.log2((a.box.w * b.body.h) / (b.box.w * a.body.h)));
  return likeness(lookOf(a), lookOf(b)) - 0.2 * Math.max(0, narrower - 0.2);
}

export type Chosen = { writings: Map<string, Writing[]>; lines: Lines; pen: number; /** The usual pen of the page a writing is from. */ penOf: (w: Writing) => number; /** What speaks against each writing, by its id: 0 for a clean one, 1 for a bad one. */ doubts: Map<string, number>; /** Changes when any of this does. */ key: string };

/** The writings to use for each character: the first is the one people will see most, the others take turns with it. */
export function choose({ letters, off = [], main = {}, settings }: Project): Chosen {
  const gone = new Set(off), usable = letters.filter((l) => !gone.has(l.id) && l.ink.length).map(measure);
  const key = `${usable.map(({ key, letter: l }) => [key, l.id, l.ch, l.sure, l.source, l.flags, JSON.stringify(l.tweak)].join()).join(" ")} ${Object.values(main).join()} ${settings.vary} ${settings.fill}`;
  return choices(key, () => ({ ...pick(usable, main, settings), key }));
}

function pick(usable: Writing[], main: Record<string, string>, settings: Settings): Omit<Chosen, "key"> {
  const real = new Map<string, Writing[]>();
  for (const w of usable) if (w.letter.source !== "suggested") real.set(w.letter.ch, [...(real.get(w.letter.ch) ?? []), w]);
  // The person's usual heights and pen come from what they wrote, or from the suggestions if there is nothing else.
  const madeUp = usable.filter((w) => w.letter.source === "suggested" && !real.has(w.letter.ch)), usual = real.size ? [...real.values()].flat() : madeUp, lines = linesOf(usual, madeUp), { pen, penOf } = pensOf(usual);
  if (settings.fill) for (const w of madeUp) if (!real.has(w.letter.ch)) real.set(w.letter.ch, [w]);

  /** What speaks against a writing: a flag, an odd shape, size or pen, stray strokes. 0 for a clean one, 1 for a bad one. */
  const doubtOf = (w: Writing, all: Writing[]) => {
    const isLetter = /[\p{L}\p{N}]/u.test(w.letter.ch), octaves = (k: number) => Math.min(1, Math.abs(Math.log2(k)));
    // How unlike its namesakes it is. The surer those are, the more they have to say, and only the better half is asked:
    // one or two spoiled ones must not make a good one look odd.
    const others = all.filter((o) => o !== w).map((o) => ({ like: alike(w, o), sure: o.letter.sure })).sort((a, b) => b.like - a.like), asked = others.slice(0, Math.ceil(others.length / 2));
    const odd = asked.reduce((s, o) => s + o.sure * (1 - o.like), 0) / asked.reduce((s, o) => s + o.sure, 0.1);
    return [
      ...(w.letter.flags ?? []).map((f) => DOUBT[f]), odd * 3, octaves(neaten(w, lines, 1).scale) * 0.35, isLetter ? Math.max(0, octaves(w.pen / penOf(w)) - 0.2) * 0.9 + Math.min(2, w.pieces - 1) * 0.25 : 0,
      topped(w.letter.ch) ? (w.above ? octaves(neatenAbove(w, lines, 1).size) * 0.6 : all.some((o) => o.above) ? 1 : 0.3) : 0,
    ].reduce((s, d) => s + d, 0);
  };
  const doubts = new Map<string, number>(), order = new Map<string, { w: Writing; doubt: number }[]>(), writings = new Map<string, Writing[]>();
  for (const [ch, all] of real) {
    const rank = ({ w, doubt }: { w: Writing; doubt: number }) => (w.letter.id === main[ch] ? Infinity : Math.log(Math.min(0.9999, w.letter.sure) / (1.0001 - Math.min(0.9999, w.letter.sure))) - AGAINST * doubt);
    order.set(ch, all.map((w) => ({ w, doubt: all.length > 1 ? doubtOf(w, all) : 0 })).sort((a, b) => rank(b) - rank(a)));
    order.get(ch)!.forEach(({ w, doubt }) => doubts.set(w.letter.id, doubt));
  }
  for (const [ch, [{ w: first }, ...others]] of order) {
    const good = others.filter(({ w, doubt }) => {
      const own = alike(w, first), { sure } = w.letter;
      // Someone may well have two ways to write a letter. But what they have not checked must look like the first one,
      // because the reader may have taken another letter for it.
      if (sure >= 1) return own > 0.6 && own <= 0.999 && doubt < 0.5;
      // Without its dot, or with a stray bit beside it, it would stand out in every other word.
      if ((first.above && !w.above) || w.pieces > first.pieces) return false;
      return sure >= SURE && own >= ALIKE && own <= 0.999 && doubt < DOUBTFUL && Math.abs(Math.log2(w.body.h / first.body.h)) < HIGHER;
    });
    writings.set(ch, [first, ...(settings.vary ? good.slice(0, MOST - 1).map((g) => g.w) : [])]);
  }
  return { writings, lines, pen, penOf, doubts };
}

/** A page with fewer letters than this says too little about the pen it was written with. */
const PAGE = 12;
/**
 * The pen of the font is that of the page with the most letters, the earlier one of two alike. Between two pages in
 * different pens a common average would lie on the edge: with one letter more or less, the whole font would change.
 */
function pensOf(usual: Writing[]): Pick<Chosen, "pen" | "penOf"> {
  const plain = usual.filter((w) => /[a-z0-9]/i.test(w.letter.ch)), pages = new Map<string, number[]>(), from = (w: Writing) => w.letter.from?.page ?? "";
  for (const w of plain) pages.set(from(w), [...(pages.get(from(w)) ?? []), w.pen]);
  const large = [...pages].filter(([, all]) => all.length >= PAGE).map(([page, all]) => ({ page, count: all.length, pen: median(all) })), most = large.reduce<(typeof large)[0] | null>((a, b) => (a && a.count >= b.count ? a : b), null);
  const pen = most?.pen || median(plain.map((w) => w.pen)) || median(usual.map((w) => w.pen)) || 50, of = new Map(large.map((p) => [p.page, p.pen]));
  return { pen, penOf: (w) => of.get(from(w)) ?? pen };
}
