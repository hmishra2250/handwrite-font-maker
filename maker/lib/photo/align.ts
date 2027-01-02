import { median } from "../pen/geom";
import { CLASSES, NOT_A_LETTER } from "./classes";
import { HEIGHTS } from "./heights";
import { CELLS, crop, MEASURES, type LineShape, type Piece, type Pieces } from "./pieces";
import type { Reader } from "./reader";

/**
 * Finds each letter of a known text in the pieces of a photo. The text and the pieces are walked through together, and of
 * all ways to pair them up the cheapest one wins: a letter may take one to six neighbouring pieces, pieces and letters may
 * be left over, and a line of writing may start at any word of the text, so lines can be missing, repeated, in another
 * order or broken differently.
 */
export type Match = {
  /** Which character of the text, counted without spaces, and what it is. */
  at: number;
  ch: string;
  /** Numbers of its pieces. */
  pieces: number[];
  line: number;
  /** How well the picture fits the letter, how much it looks like one whole letter of any kind, and how well its height and place fit. All 0 to 1. */
  chance: number;
  whole: number;
  place: number;
  /** How likely it is that this is that letter, whole and alone, when every way through the text counts and not just the cheapest. */
  belief: number;
  /** How well the cutting network agrees with the ink this letter got, 0 to 1. Missing where no network looked. */
  clear?: number;
  /** The reader is certain that this is another character, but there is nothing better. */
  odd?: boolean;
};
export type LineSize = { base: LineShape; xHeight: number; sure: boolean };
export type Alignment = { matches: Match[]; lines: LineSize[]; /** Average cost of a letter; below about 1.5 is a good reading. */ cost: number; /** Pieces no letter wanted. */ left: number[] };

/** Most pieces one letter can have, and the widest a letter gets, in usual heights. */
export const MOST = 6, WIDEST = 2.7;
const ALIKE = ["cC(", "oO0", "sS5$", "vVuU", "wW", "xX", "zZ2", "kK", "pP", "yY", "jJ", "lI1|/!iíÍ", "',`", "-_~", ".·", "tT+", "fF", "mM", "nN", "gq9", "B8", "eé", "aá@", "oó", "uúüU", "nñ", ":;", "G6", "b6", "rr", "<(", ">)", "[C(", "])", "{(", "})", "&8", "ªa", "ºo", "£E", "€C"];
const index = new Map(CLASSES.map((c, i) => [c, i])), alike = CLASSES.map((c) => [...new Set(ALIKE.filter((g) => g.includes(c)).flatMap((g) => [...g]))].filter((d) => d !== c && index.has(d)).map((d) => index.get(d)!));
/** Marks that are two strokes side by side. */
const OPEN = CLASSES.map((c) => '"%“”„«»½¼¾‰'.includes(c));
const SAME: Record<string, string> = { "’": "'", "‘": "'", "“": '"', "”": '"', "„": '"', "–": "-", "—": "-", "…": ".", "×": "x", "·": "." };

/** What things cost in the matching, as negative logarithms of how likely they are. Tuned with tools/photo/tune.ts. */
export const PRICE = {
  /** Leaving out a letter of the text, and a piece of ink: a little for a speck, up to `most` for a whole letter. */
  letter: 4.6, speck: 0.7, ink: 5, most: 5.5,
  /** How much the reader's "not one whole letter" counts: 1 takes it at its word, 0 not at all. And what being whole is worth. */
  veto: 0.35, bonus: 1,
  /** The least chance the reader's answer can have, before size is looked at. */
  floor: 8.5,
  /** Weight of height, depth and width: roughly at first, better once the lines are known. */
  rough: 0.8, place: 0.8,
  /** Starting a written line at another line of the text, and at any other word. */
  start: 10, word: 16,
  /** Wide gaps inside a word and missing gaps between words. */
  gap: 2.2, close: 5,
  /** A torn-off bit of another mark beside the letter, and empty space inside the letter. */
  stray: 3, apart: 4,
  /** What a change in the second look must gain. */
  move: 0.3,
  /** Prices are divided by this when all ways count: above 1 leaves more room for doubt. */
  calm: 1.6,
};

export type Text = { chars: { ch: string; cls: number; /** A space or a new line comes before it. */ space: boolean; line: number }[] };
export function readText(lines: readonly string[]): Text {
  const chars: Text["chars"] = [];
  lines.forEach((l, line) => {
    let space = true;
    for (const c of l.normalize("NFC")) {
      if (/\s/.test(c)) {
        space = true;
        continue;
      }
      chars.push({ ch: c, cls: index.get(SAME[c] ?? c) ?? index.get((SAME[c] ?? c).normalize("NFD")[0]) ?? -1, space, line });
      space = false;
    }
  });
  return { chars };
}

/** Shows the reader some groups of pieces and returns its answers, one row for each. */
export type Look = (groups: readonly (readonly number[])[]) => Float32Array;
/** `beat` is called now and then while many are shown, to say that the work goes on. */
export const lookWith = (p: Pieces, reader: Reader, pen: number, size: number, beat: () => void = () => {}): Look => (groups) => {
  const out = new Float32Array(groups.length * reader.answers), pictures = new Float32Array(Math.min(AT_ONCE, groups.length) * CELLS), measures = new Float32Array(Math.min(AT_ONCE, groups.length) * MEASURES);
  for (let from = 0; from < groups.length; from += AT_ONCE) {
    const n = Math.min(AT_ONCE, groups.length - from);
    for (let k = 0; k < n; k++) {
      const ids = groups[from + k];
      measures.set(crop(p, ids, pen, size, p.middles[p.list[ids[0] - 1].line], pictures, k * CELLS), k * MEASURES);
    }
    out.set(reader.read(pictures.subarray(0, n * CELLS), measures.subarray(0, n * MEASURES), n), from * reader.answers);
    if (from) beat();
  }
  return out;
};
/** A multiple of what goes through the network together. */
const AT_ONCE = 256;

/** What the reader thinks of every run of neighbouring pieces. `slot` says which row belongs to the run of m pieces from piece i. */
export type Guesses = { slot: Int32Array; chance: Float32Array; answers: number; count: number };
export function guess(p: Pieces, reader: Reader, pen: number, size: number, beat?: () => void): Guesses {
  const n = p.list.length, slot = new Int32Array(n * MOST).fill(-1), runs: number[][] = [];
  for (let i = 0; i < n; i++) {
    let left = Infinity, right = -Infinity;
    for (let g = 1; g <= MOST && i + g <= n && p.list[i + g - 1].line === p.list[i].line; g++) {
      const q = p.list[i + g - 1];
      left = Math.min(left, q.x0);
      right = Math.max(right, q.x1);
      if (right - left > WIDEST * size) break;
      slot[i * MOST + g - 1] = runs.length;
      runs.push(Array.from({ length: g }, (_, k) => i + 1 + k));
    }
  }
  return { slot, chance: lookWith(p, reader, pen, size, beat)(runs), answers: reader.answers, count: runs.length };
}

type Bounds = { x0: number; y0: number; x1: number; y1: number };
/** What does not depend on the letter: where a group of pieces is, and what speaks against it being one letter at all. */
type Shape = {
  box: Bounds;
  line: number;
  /** Empty space before it on its line, in usual heights. NaN at the start of a line. */
  before: number;
  /** Torn-off bits of other marks beside it, and the widest empty space inside. */
  stray: number;
  gap: number;
};
function shapeOf(p: Pieces, ids: readonly number[], size: number): Shape {
  // The marks it is made of: pieces that hang together inside the group.
  const marks: (Bounds & { torn: boolean })[] = [], { line } = p.list[ids[0] - 1];
  for (const i of ids) {
    let q = p.list[i - 1];
    if (ids.includes(q.prev)) continue;
    const mark = { x0: q.x0, y0: q.y0, x1: q.x1, y1: q.y1, torn: q.prev > 0 };
    while (ids.includes(q.next)) {
      q = p.list[q.next - 1];
      mark.x0 = Math.min(mark.x0, q.x0), mark.y0 = Math.min(mark.y0, q.y0), mark.x1 = Math.max(mark.x1, q.x1), mark.y1 = Math.max(mark.y1, q.y1);
    }
    mark.torn ||= q.next > 0;
    marks.push(mark);
  }
  marks.sort((q, r) => q.x0 - r.x0);
  let stray = 0, gap = 0, reach = NaN;
  for (let j = 1; j < marks.length; j++) {
    const q = marks[j - 1], r = marks[j];
    // Dots and accents stand over their letter and not beside it.
    if (r.x0 <= q.x1 || Math.min(q.y1, r.y1) < Math.max(q.y0, r.y0) - 0.1 * size) continue;
    gap = Math.max(gap, (r.x0 - q.x1) / size);
    if (q.torn || r.torn) stray++;
  }
  for (let k = Math.max(1, ids[0] - 3); k < ids[0]; k++) if (p.list[k - 1].line === line) reach = reach > p.list[k - 1].x1 ? reach : p.list[k - 1].x1;
  const box = { x0: marks[0].x0, y0: Math.min(...marks.map((q) => q.y0)), x1: Math.max(...marks.map((q) => q.x1)), y1: Math.max(...marks.map((q) => q.y1)) };
  return { box, line, before: (box.x0 - reach) / size, stray, gap };
}

/** Pairs up text and pieces. With `look` single pieces that stand out of order, were torn off or left over get a second look at the end. */
export function align(p: Pieces, text: Text, g: Guesses, pen: number, size: number, look?: Look): Alignment {
  const shapes: Shape[] = [], skip = p.list.map((q) => Math.min(PRICE.most, PRICE.speck + (PRICE.ink * q.size) / (pen * size)));
  for (let i = 0; i < p.list.length; i++) for (let m = 1; m <= MOST && g.slot[i * MOST + m - 1] >= 0; m++) shapes[g.slot[i * MOST + m - 1]] = shapeOf(p, Array.from({ length: m }, (_, k) => i + 1 + k), size);
  let price = prices(text, g, shapes, size, null), result = walk(p, text, g, price, skip), lines = measure(p, result.matches, size);
  // Once the size and the line of the writing are known, height and place tell p from P and a comma from an apostrophe.
  for (let round = 0; round < 2; round++) {
    price = prices(text, g, shapes, size, lines);
    result = walk(p, text, g, price, skip);
    if (!look) dots(p, result, size);
    lines = measure(p, result.matches, size);
  }
  if (look) {
    const { cost } = result;
    refine(p, text, g, result, look, skip, size, lines);
    believe(p, text, g, result.matches, price, skip, cost);
    lines = measure(p, result.matches, size);
  }
  for (const m of result.matches) m.place = Math.exp(-placeCost(boxOf(p, m.pieces), text.chars[m.at].cls, lines[m.line]));
  return { matches: result.matches, left: result.left, cost: result.total / Math.max(1, result.matches.length), lines };
}

/**
 * Fills in `belief`. All ways through text and pieces count here, each by its price, going forwards and backwards through
 * the same table as the walk. What counts for a letter is every way that gives this character nearly the same ink.
 */
function believe(p: Pieces, text: Text, g: Guesses, matches: Match[], price: Float32Array, skip: number[], cost: Float32Array) {
  const n = p.list.length, T = text.chars.length, W = T + 1, on = new Float64Array((n + 1) * W), back = new Float64Array((n + 1) * W), { calm } = PRICE, e = (v: number) => Math.exp(-v / calm);
  // Each row is kept relative to its cheapest way, or the numbers would become too small.
  const low = Float64Array.from({ length: n + 1 }, (_, i) => cost.subarray(i * W, (i + 1) * W).reduce((a, b) => Math.min(a, b), Infinity)), letter = e(PRICE.letter), starts = text.chars.map((_, t) => e(startAt(text, t)));
  const first = (i: number) => i < n && (i === 0 || p.list[i - 1].line !== p.list[i].line);
  on[0] = 1;
  for (let i = 0; i <= n; i++) {
    const row = i * W;
    if (first(i)) {
      let sum = 0;
      for (let t = 0; t <= T; t++) sum += on[row + t];
      for (let t = 0; t < T; t++) on[row + t] += sum * starts[t];
    }
    const pass = i < n ? e(skip[i] + low[i] - low[i + 1]) : 0;
    for (let t = 0; t <= T; t++) {
      const f = on[row + t];
      if (f < 1e-7) continue;
      if (t < T) on[row + t + 1] += f * letter;
      if (i === n) continue;
      on[row + W + t] += f * pass;
      if (t < T) for (let m = 1; m <= MOST && i + m <= n; m++) {
        const slot = g.slot[i * MOST + m - 1];
        if (slot < 0) break;
        const v = price[slot * T + t] + low[i] - low[i + m];
        if (v < 18 * calm) on[(i + m) * W + t + 1] += f * e(v);
      }
    }
  }
  const all = on.subarray(n * W).reduce((a, b) => a + b, 0), cls = [...new Set(text.chars.map((c) => c.cls))], column = text.chars.map((c) => cls.indexOf(c.cls)), K = cls.length, share = new Float32Array(g.count * K);
  back.fill(1, n * W);
  for (let i = n - 1; i >= 0; i--) {
    const row = i * W, pass = e(skip[i] + low[i] - low[i + 1]);
    for (let t = T; t >= 0; t--) {
      let b = back[row + W + t] * pass + (t < T ? back[row + t + 1] * letter : 0);
      const f = on[row + t] / all;
      if (t < T) for (let m = 1; m <= MOST && i + m <= n; m++) {
        const slot = g.slot[i * MOST + m - 1];
        if (slot < 0) break;
        const v = price[slot * T + t] + low[i] - low[i + m];
        if (v > 18 * calm) continue;
        const way = e(v) * back[(i + m) * W + t + 1];
        b += way;
        share[slot * K + column[t]] += f * way;
      }
      back[row + t] = b;
    }
    if (first(i)) {
      let sum = 0;
      for (let t = 0; t < T; t++) sum += starts[t] * back[row + t];
      for (let t = 0; t <= T; t++) back[row + t] += sum;
    }
  }
  for (const m of matches) {
    const c = column[m.at], from = m.pieces[0], to = m.pieces[m.pieces.length - 1], mine = m.pieces.reduce((s, i) => s + p.list[i - 1].size, 0);
    // Letters the second look put together from pieces that are no run of neighbours have no such way; for them roughly the same ink will do.
    for (const near of [0.14, 0.5]) {
      m.belief = 0;
      for (let i = Math.max(1, from - MOST + 1); i <= to; i++) for (let k = 1, both = 0, other = 0; k <= MOST; k++) {
        const slot = g.slot[(i - 1) * MOST + k - 1];
        if (slot < 0) break;
        const { size } = p.list[i + k - 2];
        if (m.pieces.includes(i + k - 1)) both += size;
        else other += size;
        if (mine - both + other < near * mine) m.belief += share[slot * K + c];
      }
      if (m.belief > 0.05) break;
    }
    m.belief = Math.min(1, m.belief);
  }
}

/**
 * The walk takes pieces strictly in their order and at most MOST of them. Here single pieces, or all pieces of one mark,
 * may go to a letter nearby or be taken from one, as long as the reader likes the letters better afterwards.
 */
function refine(p: Pieces, text: Text, g: Guesses, r: { matches: Match[]; left: number[] }, look: Look, skip: number[], size: number, lines: LineSize[]) {
  const { matches } = r, owner = new Int32Array(p.list.length + 1).fill(-1), known = new Map<string, { row: Float32Array; shape: Shape }>(), key = (ids: number[]) => ids.join();
  matches.forEach((m, k) => m.pieces.forEach((i) => (owner[i] = k)));
  const learn = (groups: number[][]) => {
    const fresh = [...new Map(groups.filter((ids) => ids.length && !known.has(key(ids))).map((ids) => [key(ids), ids])).values()];
    if (!fresh.length) return;
    const rows = look(fresh);
    fresh.forEach((ids, k) => known.set(key(ids), { row: rows.subarray(k * g.answers, (k + 1) * g.answers), shape: shapeOf(p, ids, size) }));
  };
  const price = (ids: number[], at: number) => {
    const { row, shape } = known.get(key(ids))!, { cls } = text.chars[at];
    return worth(row, 0, shape, cls) + PRICE.place * placeCost(shape.box, cls, lines[shape.line]);
  };
  const run = (ids: number[]) => ids[ids.length - 1] - ids[0] + 1 === ids.length && g.slot[(ids[0] - 1) * MOST + ids.length - 1] >= 0;
  type Move = { what: number[]; from: number; to: number; gain: number };
  let touched = new Set(matches.keys());
  for (let round = 0; round < 5 && touched.size; round++) {
    const moves = new Map<string, Move>(), add = (what: number[], from: number, to: number) => moves.set(`${key(what)} ${to}`, { what, from, to, gain: 0 });
    const after = (m: Move) => ({ a: m.from < 0 ? [] : matches[m.from].pieces.filter((i) => !m.what.includes(i)), b: m.to < 0 ? [] : [...matches[m.to].pieces, ...m.what].sort((x, y) => x - y) });
    matches.forEach((m, k) => {
      const box = boxOf(p, m.pieces);
      for (const q of p.list) {
        const o = owner[q.id];
        if (o === k || Math.abs(q.line - m.line) > 1 || q.x0 > box.x1 + 0.35 * size || q.x1 < box.x0 - 0.35 * size || q.y0 > box.y1 + 0.5 * size || q.y1 < box.y0 - 1.1 * size || !(touched.has(k) || (o >= 0 && touched.has(o)))) continue;
        const tied = m.pieces.includes(q.prev) || m.pieces.includes(q.next), mark = markOf(p, q.id).filter((i) => owner[i] === o), whole = !p.list[mark[0] - 1].prev && !p.list[mark[mark.length - 1] - 1].next;
        // A bit of another mark stays with that mark.
        if (tied) add([q.id], o, k);
        else if (whole) add(mark, o, k);
      }
      // And what a letter would be better without.
      if (touched.has(k) && m.pieces.length > 1) for (const i of m.pieces) if (!m.pieces.includes(p.list[i - 1].prev) || !m.pieces.includes(p.list[i - 1].next)) add([i], k, -1);
    });
    const all = [...moves.values()].filter((m) => {
      const { a, b } = after(m);
      // Emptying a letter is for the walk to decide, and it has already weighed what it could.
      return (m.from < 0 || a.length > 0) && !((m.from < 0 || run(a)) && (m.to < 0 || run(b)) && m.from >= 0 && m.to >= 0);
    });
    learn([...matches.map((m) => m.pieces), ...all.flatMap((m) => [after(m).a, after(m).b])]);
    for (const m of all) {
      const { a, b } = after(m), lost = m.what.reduce((s, i) => s + skip[i - 1], 0);
      if (m.from >= 0) m.gain += price(matches[m.from].pieces, matches[m.from].at) - price(a, matches[m.from].at);
      if (m.to >= 0) m.gain += price(matches[m.to].pieces, matches[m.to].at) - price(b, matches[m.to].at);
      if (m.to < 0) m.gain -= lost;
      // Dust near a letter is no reason to take it in; ink that hangs on the letter is.
      else if (m.from < 0) m.gain += m.what.some((i) => matches[m.to].pieces.includes(p.list[i - 1].prev) || matches[m.to].pieces.includes(p.list[i - 1].next)) ? lost : 0;
    }
    const used = new Set<number>();
    for (const m of all.filter((m) => m.gain > PRICE.move).sort((x, y) => y.gain - x.gain)) {
      if ((m.from >= 0 && used.has(m.from)) || (m.to >= 0 && used.has(m.to))) continue;
      const { a, b } = after(m);
      if (m.from >= 0) matches[m.from].pieces = a, used.add(m.from);
      if (m.to >= 0) matches[m.to].pieces = b, used.add(m.to);
      for (const i of m.what) owner[i] = m.to;
    }
    touched = used;
  }
  for (const m of matches) {
    const row = known.get(key(m.pieces))?.row;
    if (row) m.chance = chanceOf(row, 0, text.chars[m.at].cls), (m.whole = 1 - row[NOT_A_LETTER]);
  }
  r.left = p.list.filter((q) => owner[q.id] < 0).map((q) => q.id);
}
/** All pieces that were cut from the same mark, in order. */
function markOf(p: Pieces, id: number): number[] {
  const out = [id];
  while (p.list[out[0] - 1].prev) out.unshift(p.list[out[0] - 1].prev);
  while (p.list[out[out.length - 1] - 1].next) out.push(p.list[out[out.length - 1] - 1].next);
  return out;
}

/**
 * How well each row of writing reads as the text: the average logarithm of its chances. On 50 photos of real pages
 * (tools/photo/extra.ts) rows of the text had -2.6 or more, and 98 of 100 rows that say something else less than -3.1.
 */
const ROW = { foreign: -3, behind: 1.2, plain: -1.8, letters: 15, twice: 0.5 };
const readsOf = (a: Alignment) => a.lines.map((_, k) => {
  const m = a.matches.filter((q) => q.line === k);
  return { n: m.length, log: m.reduce((s, q) => s + Math.log(Math.max(1e-4, q.chance)), 0) / Math.max(1, m.length) };
});
/** Leaves out rows that say something else than the text, such as a heading or the rest of a letter. The matching gives every row the words that fit it best, however badly, and even if they stand in another row already. */
export function onlyText(a: Alignment): Alignment {
  const rows = readsOf(a), best = Math.max(...rows.map((r) => (r.n > 5 ? r.log : -Infinity))), foreign = rows.map((r, k) => {
    if (!r.n || r.log >= ROW.foreign || r.log >= best - ROW.behind) return false;
    // A row of signs or of poor writing reads badly too, but then nothing else on the page has its part of the text.
    const mine = a.matches.filter((m) => m.line === k), twice = mine.filter((m) => a.matches.some((q) => q.at === m.at && q.line !== k && rows[q.line].log > r.log));
    return twice.length > ROW.twice * mine.length;
  });
  if (!foreign.includes(true)) return a;
  const out = a.matches.filter((m) => foreign[m.line]);
  return { ...a, matches: a.matches.filter((m) => !foreign[m.line]), lines: a.lines.map((l, k) => (foreign[k] ? NOWHERE : l)), left: [...a.left, ...out.flatMap((m) => m.pieces)].sort((x, y) => x - y) };
}
/** Whether at least one long row says just what the text says, whatever else is on the page. */
export const oneReads = (a: Alignment) => readsOf(a).some((r) => r.n >= ROW.letters && r.log > ROW.plain);

/** How much of the ink on the page belongs to letters that look right, 0 to 1. Low when the page says something else than the text. */
export function fitOf(p: Pieces, a: Alignment): number {
  let all = 0, good = 0;
  for (const q of p.list) all += q.size;
  for (const m of a.matches) for (const i of m.pieces) good += p.list[i - 1].size * looks(m);
  return good / Math.max(1, all);
}
const looks = (m: Match) => Math.min(1, m.chance * 1.5) * (0.4 + 0.6 * m.place);
/** How much of the text was found and looks right, 0 to 1. */
export const foundOf = (a: Alignment, text: Text): number => a.matches.reduce((sum, m) => sum + looks(m), 0) / Math.max(1, text.chars.length);

export const boxOf = (p: Pieces, ids: readonly number[]): Bounds => ids.reduce<Bounds>((b, i) => {
  const q = p.list[i - 1];
  return { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) };
}, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });

/** How unusual the height, depth and width are for this character. */
function placeCost(b: Bounds, cls: number, line: LineSize | undefined): number {
  if (!line || cls < 0) return 0;
  const [top, bottom, wide, st, sb, sw] = HEIGHTS[cls], y = line.base((b.x0 + b.x1) / 2), xh = line.xHeight, soft = line.sure ? 1 : 1.6;
  const t = ((y - b.y0) / xh - top) / (st * 1.5 * soft), d = ((y - b.y1) / xh - bottom) / (sb * 1.7 * soft), w = ((b.x1 - b.x0) / xh - wide) / (sw * 2.2 * soft + 0.12 * wide);
  return 0.5 * (Math.min(9, t * t) + Math.min(9, d * d) + Math.min(5, w * w));
}

/** How well the looks and the place of some ink fit a character, for comparing two ways to cut it. */
export function weigh(row: Float32Array, b: Bounds, cls: number, line: LineSize | undefined): { cost: number } & Pick<Match, "chance" | "whole" | "place"> {
  const place = placeCost(b, cls, line);
  const chance = chanceOf(row, 0, cls);
  return { cost: PRICE.bonus * Math.log(Math.max(0.01, row[NOT_A_LETTER])) - Math.log(Math.max(Math.exp(-PRICE.floor), chance)) + PRICE.place * place, chance, whole: 1 - row[NOT_A_LETTER], place: Math.exp(-place) };
}

/** The same without knowing the line it stands on: only whether a mark is far too large or small for this character. */
function sizeCost(high: number, wide: number, cls: number): number {
  if (cls < 0) return 0;
  const [top, bottom, w, st, sb, sw] = HEIGHTS[cls], h = top - bottom, a = (high - h) / (1.6 * Math.hypot(st, sb) + 0.25 * h + 0.1), b = (wide - w) / (2.2 * sw + 0.25 * w + 0.1);
  return 0.5 * (Math.min(9, a * a) + Math.min(9, b * b));
}

/** What a group of pieces costs as this character, by its looks alone. */
function worth(chance: Float32Array, at: number, s: Shape, cls: number): number {
  return PRICE.bonus * Math.log(Math.max(0.01, chance[at + NOT_A_LETTER])) - Math.log(Math.max(Math.exp(-PRICE.floor), chanceOf(chance, at, cls))) + PRICE.stray * s.stray + (OPEN[cls] ? 0 : PRICE.apart * Math.max(0, s.gap - 0.1));
}

/** What it costs to take each run for each character of the text: one row for each run. */
function prices(text: Text, g: Guesses, shapes: Shape[], size: number, lines: LineSize[] | null): Float32Array {
  // Before the lines are known the height of a small x is a guess.
  const rough = size * 0.75, T = text.chars.length, out = new Float32Array(g.count * T);
  shapes.forEach((s, k) => {
    const { box, before } = s, known = new Map<number, number>();
    for (let t = 0; t < T; t++) {
      const { cls, space } = text.chars[t];
      // The same character has the same price wherever it stands in the text, but for the space before it.
      let own = known.get(cls);
      if (own === undefined) {
        own = worth(g.chance, k * g.answers, s, cls) + (lines ? PRICE.place * placeCost(box, cls, lines[s.line]) : PRICE.rough * sizeCost((box.y1 - box.y0) / rough, (box.x1 - box.x0) / rough, cls));
        known.set(cls, own);
      }
      const gap = Number.isNaN(before) ? (space ? 1 : 0) : before;
      out[k * T + t] = own + (space ? Math.min(1.6, Math.max(0, 0.22 - gap) * PRICE.close) : Math.min(2.4, Math.max(0, gap - 0.7) * PRICE.gap));
    }
  });
  return out;
}

/** The cheapest way through text and pieces together. `skip` is what each piece costs to leave out. */
function walk(p: Pieces, text: Text, g: Guesses, price: Float32Array, skip: number[]): { matches: Match[]; total: number; left: number[]; /** The cheapest way to every pair of piece and character. */ cost: Float32Array } {
  const n = p.list.length, T = text.chars.length, W = T + 1, cost = new Float32Array((n + 1) * W).fill(Infinity), back = new Int32Array((n + 1) * W);
  cost[0] = 0;
  for (let i = 0; i <= n; i++) {
    const row = i * W;
    if (i < n && (i === 0 || p.list[i - 1].line !== p.list[i].line)) {
      let best = 0;
      for (let t = 1; t <= T; t++) if (cost[row + t] < cost[row + best]) best = t;
      for (let t = 0; t < T; t++) {
        const jump = cost[row + best] + startAt(text, t);
        if (t !== best && jump < cost[row + t]) {
          cost[row + t] = jump;
          back[row + t] = 100 + best;
        }
      }
    }
    for (let t = 0; t <= T; t++) {
      const c = cost[row + t];
      if (c === Infinity) continue;
      if (t < T && c + PRICE.letter < cost[row + t + 1]) {
        cost[row + t + 1] = c + PRICE.letter;
        back[row + t + 1] = 8;
      }
      if (i === n) continue;
      if (c + skip[i] < cost[row + W + t]) {
        cost[row + W + t] = c + skip[i];
        back[row + W + t] = 7;
      }
      if (t === T) continue;
      for (let m = 1; m <= MOST && i + m <= n; m++) {
        const slot = g.slot[i * MOST + m - 1];
        if (slot < 0) break;
        const v = c + price[slot * T + t], to = (i + m) * W + t + 1;
        if (v < cost[to]) {
          cost[to] = v;
          back[to] = m;
        }
      }
    }
  }
  let t = 0, i = n;
  for (let k = 1; k <= T; k++) if (cost[n * W + k] < cost[n * W + t]) t = k;
  const total = cost[n * W + t], matches: Match[] = [], left: number[] = [];
  while (i > 0 || t > 0) {
    const b = back[i * W + t];
    if (b >= 100) t = b - 100;
    else if (b === 8) t--;
    else if (b === 7) left.push(i--);
    else if (b >= 1) {
      const slot = g.slot[(i - b) * MOST + b - 1], { ch, cls } = text.chars[t - 1];
      matches.push({ at: t - 1, ch, pieces: Array.from({ length: b }, (_, k) => i - b + 1 + k), line: p.list[i - 1].line, chance: chanceOf(g.chance, slot * g.answers, cls), whole: 1 - g.chance[slot * g.answers + NOT_A_LETTER], place: 1, belief: 0 });
      i -= b;
      t--;
    } else break;
  }
  return { matches: matches.reverse(), total, left: left.reverse(), cost };
}
/** What it costs to begin a written line at this character of the text. */
const startAt = ({ chars }: Text, t: number) => (!chars[t].space ? Infinity : t === 0 || chars[t - 1].line !== chars[t].line ? PRICE.start : PRICE.word);
/** How likely the reader finds it that a group of pieces is this character. Look-alikes count half. `at` is where its answers begin. */
function chanceOf(chance: Float32Array, at: number, cls: number): number {
  const whole = Math.max(1e-6, 1 - chance[at + NOT_A_LETTER]);
  if (cls < 0) return 0.25 * whole;
  let c = chance[at + cls];
  for (const a of alike[cls]) c += 0.5 * chance[at + a];
  return Math.min(1, c * whole ** (PRICE.veto - 1));
}

const DOTTED = "ijáéíóúüñÁÉÍÓÚÜÑ";
/** Gives i and j their dot back when it drifted over a neighbour. */
function dots(p: Pieces, r: { matches: Match[]; left: number[] }, size: number) {
  const small = (q: Piece) => Math.max(q.y1 - q.y0, (q.x1 - q.x0) * 0.8) < size * 0.5, owner = new Map<number, Match>();
  for (const m of r.matches) for (const i of m.pieces) owner.set(i, m);
  for (const m of r.matches) {
    if (!DOTTED.includes(m.ch)) continue;
    const body = m.pieces.map((i) => p.list[i - 1]).sort((a, b) => b.y1 - b.y0 - (a.y1 - a.y0))[0];
    if (m.pieces.some((i) => p.list[i - 1] !== body && small(p.list[i - 1]) && p.list[i - 1].y1 < body.y0 + size * 0.2)) continue;
    let best: Piece | null = null, least = size * 1.15;
    for (const q of p.list) {
      if (q.line !== body.line || q === body || !small(q) || q.y1 > body.y0 + size * 0.15 || body.y0 - q.y1 > size * 1.5) continue;
      const o = owner.get(q.id);
      if (o && (o === m || DOTTED.includes(o.ch) || o.pieces.length < 2 || "!?:;%=\"'".includes(o.ch))) continue;
      const far = Math.hypot(q.mid - body.mid, 0.3 * Math.max(0, body.y0 - q.y1));
      if (far < least) [least, best] = [far, q];
    }
    if (!best) continue;
    const o = owner.get(best.id);
    if (o) o.pieces = o.pieces.filter((i) => i !== best!.id);
    r.left = r.left.filter((i) => i !== best!.id);
    m.pieces = [...m.pieces, best.id].sort((a, b) => a - b);
    owner.set(best.id, m);
  }
}

const NOWHERE: LineSize = { base: () => 0, xHeight: Infinity, sure: false };
/** Finds the line each row of writing stands on, and how high its small letters are. */
function measure(p: Pieces, matches: Match[], size: number): LineSize[] {
  const count = p.lines || 1, spots = matches.filter((m) => m.chance > 0.35 && index.has(m.ch)).map((m) => {
    const b = boxOf(p, m.pieces), [top, bottom, , st, sb] = HEIGHTS[index.get(m.ch)!];
    return { line: m.line, x: (b.x0 + b.x1) / 2, y0: b.y0, y1: b.y1, top, bottom, st, sb };
  });
  // Height of a small x: from the letters whose tops are well above their bottoms.
  const heights = (s: typeof spots) => median(s.filter((q) => q.top - q.bottom > 0.7).map((q) => (q.y1 - q.y0) / (q.top - q.bottom)));
  const all = heights(spots) || size * 0.75, slopes: number[] = [], out: LineSize[] = [];
  const fits = Array.from({ length: count }, (_, k) => {
    const s = spots.filter((q) => q.line === k), xh = s.length > 5 ? 0.5 * heights(s) + 0.5 * all : all;
    // Straight line through the feet of the letters, each moved to where the base line should be; far-off ones count little.
    const feet = s.map((q) => ({ x: q.x, y: q.y1 + q.bottom * xh, w: 0.14 / (q.sb + 0.02) }));
    let a = median(feet.map((f) => f.y)), b = 0;
    const cx = median(feet.map((f) => f.x));
    for (let round = 0; round < 8 && feet.length > 3; round++) {
      let S = 0, X = 0, Y = 0, XX = 0, XY = 0;
      for (const f of feet) {
        const r = f.y - a - b * (f.x - cx), w = f.w / (1 + (r / (0.16 * xh)) ** 2), u = f.x - cx;
        S += w, X += w * u, Y += w * f.y, XX += w * u * u, XY += w * u * f.y;
      }
      XX += 25 * size * size;
      const det = S * XX - X * X;
      [a, b] = [(XX * Y - X * XY) / det, (S * XY - X * Y) / det];
    }
    if (feet.length > 7) slopes.push(b);
    return { a, b, cx, xh, n: feet.length };
  });
  const slope = median(slopes) || 0;
  fits.forEach((f, k) => {
    const b = f.n > 7 ? f.b : slope;
    out[k] = { base: f.n ? (x) => f.a + b * (x - f.cx) : () => NaN, xHeight: f.xh, sure: f.n > 5 };
  });
  // Lines without a readable letter: no opinion about places on them.
  return out.map((l, k) => (fits[k].n ? l : NOWHERE));
}
