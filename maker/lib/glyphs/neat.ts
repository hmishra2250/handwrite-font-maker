import { clamp, median } from "../pen/geom";
import { LINES } from "../types";
import { topped, NOT_ABOVE, type Writing } from "./measure";

/**
 * The heights one person usually writes to, in font units, and how much their letters wander around them. `float` is the
 * white between a small letter and its dot or accent.
 */
export type Lines = { base: number; x: number; cap: number; tall: number; digit: number; tail: number; float: number; wander: { bottom: number; top: number } };
type Line = Exclude<keyof Lines, "wander" | "float">;

/** Which lines the bottom and the top of a character stand on. */
const ROWS: [chars: string, bottom: Line, top: Line][] = [
  ["aceimnorsuvwxzıæœø", "base", "x"], ["gjpqyȷ", "tail", "x"], ["bdfhklßđðħł", "base", "tall"], ["þ", "tail", "tall"],
  ["ABCDEFGHIJKLMNOPQRSTUVWXYZÆŒØĐŁÞ!?&#%€£¥", "base", "cap"], ["0123456789", "base", "digit"],
];
/** Signs: their usual height as a share of the capitals' (0: any), and which part of them, from foot 0 to top 1, belongs where. */
const SIGNS: [chars: string, height: number, part: 0 | 0.5 | 1, place: (l: Lines) => number][] = [
  [".", 0.14, 0, (l) => l.base], ["…", 0, 0, (l) => l.base], [":", 0.6, 0, (l) => l.base], [",", 0.4, 0.5, (l) => l.base + l.x * 0.04], [";", 0.85, 0, (l) => l.base - l.x * 0.14],
  ["'\"’‘“”*^", 0.42, 1, (l) => l.cap], ["º°ª", 0.35, 1, (l) => l.cap], ["-", 0, 0.5, (l) => l.x * 0.52], ["_", 0, 0.5, (l) => l.tail * 0.5], ["+=~×÷±", 0, 0.5, (l) => l.digit * 0.5], ["<>", 0.7, 0.5, (l) => l.digit * 0.5],
  ["()[]{}/\\|", 1.15, 0.5, (l) => (l.cap + l.tail * 0.5) / 2], ["¿¡", 1.1, 1, (l) => l.x * 1.1], ["$", 1.25, 0.5, (l) => l.cap * 0.5], ["@", 1, 0.5, (l) => l.cap * 0.45],
];
const signOf = new Map(SIGNS.flatMap(([chars, height, part, place]) => [...chars].map((c) => [c, { height, part, place }] as const)));
const rowOf = new Map(ROWS.flatMap(([chars, bottom, top]) => [...chars].map((c) => [c, { bottom, top }] as const)));
/** Letters whose foot hangs below the line in some hands and not in others. */
const MAY_HANG = "fzßJQYF1345679";

/** Usual heights compared to that of small letters, measured on forty people, for lines that someone has not shown us. */
const SHARE: Record<Exclude<Line, "base">, number> = { x: 1, cap: 1.39, tall: 1.8, digit: 1.43, tail: -0.87 };

const spread = (v: number[]) => 1.48 * median(v.map((x) => Math.abs(x - median(v))));
/** Capitals and tall small letters leave less room for an accent. */
const high = (w: Writing, lines: Lines) => w.body.h > lines.x * 1.3;

/** Finds the lines someone writes on. Those that no letter of theirs shows come from other letters of theirs, or from the ones made up for them. */
export function linesOf(writings: Writing[], madeUp: Writing[] = []): Lines {
  // Signs have no say: many people write ! and ? taller than their capitals.
  const on = (all: Writing[], line: Line, side: "bottom" | "top") => all.filter((w) => /[\p{L}\p{N}]/u.test(w.letter.ch) && rowOf.get(w.letter.ch)?.[side] === line);
  const top = (w: Writing) => w.body.y + w.body.h, foot = (w: Writing) => w.body.y, some = (v: number[]) => (v.length ? median(v) : undefined);
  const seen = (all: Writing[], line: Line) => some(line === "tail" ? on(all, line, "bottom").map(foot) : on(all, line, "top").map(top));
  const by = (line: keyof typeof SHARE, other: keyof typeof SHARE) => { const y = seen(writings, other); return y && (y * SHARE[line]) / SHARE[other]; };
  const find = (line: Line) => seen(writings, line) ?? seen(madeUp, line), sits = on(writings, "base", "bottom").filter((w) => !MAY_HANG.includes(w.letter.ch));
  const x = find("x") ?? by("x", "cap") ?? by("x", "tall") ?? by("x", "digit") ?? LINES.xHeight, floats = writings.flatMap((w) => (w.above && w.body.h < x * 1.8 ? [w.above.y - top(w)] : []));
  return {
    base: median(sits.map(foot)), x, tall: find("tall") ?? x * SHARE.tall, tail: find("tail") ?? x * SHARE.tail,
    // Capitals and digits of one person are about equally high, so each shows the other better than made-up ones do.
    cap: seen(writings, "cap") ?? by("cap", "digit") ?? find("cap") ?? x * SHARE.cap, digit: seen(writings, "digit") ?? by("digit", "cap") ?? find("digit") ?? x * SHARE.digit,
    float: clamp(floats.length ? median(floats) : x * 0.15, x * 0.12, x * 0.3), wander: { bottom: clamp(spread(sits.map(foot)) || 12, 8, 30), top: clamp(spread(on(writings, "x", "top").map(top)) || 18, 12, 45) },
  };
}

/**
 * Leaves small differences as they are, lets no letter stand further out than about 0.8 of `limit`, and puts one that is
 * far out right back: when people write a letter twice, a big difference is hardly ever there both times.
 */
const ease = (off: number, limit: number) => (limit <= 0 ? 0 : off / Math.cbrt(1 + Math.abs(off / (limit * 1.3)) ** 3) ** 2);

/** How far things may stand out, as a multiple of the usual: 0 when neatest, without end when kept as written. */
const looseness = (neat: number) => (neat >= 1 ? 0 : ((1 - neat) / neat) ** 1.3);

/**
 * How to resize and move a letter so that it stands better on the person's own lines. At 0 it stays as written, at 1
 * it stands exactly on them; in between, ordinary unevenness stays and only what sticks out is pulled in.
 */
export function neaten(w: Writing, lines: Lines, neat: number): { scale: number; dy: number } {
  if (neat <= 0) return { scale: 1, dy: 0 };
  const { ch } = w.letter, [plain, ...marks] = ch.normalize("NFD"), loose = looseness(neat), down = -lines.base * Math.min(1, neat * 2), row = rowOf.get(plain);
  if (!row) {
    const sign = signOf.get(ch), { y, h } = w.box;
    if (!sign) return { scale: 1, dy: down };
    const usual = sign.height * lines.cap, scale = usual ? (usual + ease(h - usual, usual * 0.3 * loose)) / h : 1, place = sign.place(lines);
    return { scale, dy: place + ease(y + h * sign.part - place, lines.x * 0.07 * loose) - (y + h * sign.part) * scale + down };
  }
  const { y, h } = w.body, wantTop = lines[row.top];
  let wantFoot = lines[row.bottom];
  if (row.bottom === "base" && MAY_HANG.includes(ch) && y - lines.base < lines.tail * 0.45) wantFoot = lines.tail;
  const foot = wantFoot + ease(y - wantFoot, lines.wander.bottom * loose * (row.bottom === "tail" ? 2.5 : 1)), top = wantTop + ease(y + h - wantTop, lines.wander.top * loose);
  // Where a mark has grown together with the letter, that end of the letter cannot be seen: the other one places it.
  const noTop = topped(ch) && !w.above, noFoot = marks.some((m) => NOT_ABOVE.includes(m));
  if (noTop || noFoot) return { scale: 1, dy: (noTop && noFoot ? 0 : noTop ? foot - y : top - y - h) + down };
  const scale = clamp((top - foot) / Math.max(1, h), 0.4, 2.5);
  return { scale, dy: foot - y * scale + down };
}

/**
 * The size of a dot or accent compared to how it was written, the white below it, and how far its middle stands to the
 * right of the letter's. It does not grow with its letter, and comes back if it flew off.
 */
export function neatenAbove(w: Writing, lines: Lines, neat: number): { size: number; gap: number; aside: number } {
  const { body } = w, { x, y, w: wide, h } = w.above!, loose = looseness(neat), up = high(w, lines), usual = lines.float * (up ? 0.6 : 1), most = lines.x * (up ? 0.4 : 0.5);
  return {
    size: h > most ? (most + ease(h - most, lines.x * 0.08 * loose)) / h : 1,
    gap: usual + ease(y - body.y - body.h - usual, lines.x * 0.1 * loose),
    aside: ease(x + wide / 2 - body.x - body.w / 2, lines.x * 0.5 * Math.max(0.6, loose)),
  };
}
