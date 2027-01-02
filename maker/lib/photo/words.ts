import { median } from "../pen/geom";
import { PRICE, boxOf, onlyText, weigh, type Alignment, type LineSize, type Look, type Match, type Text } from "./align";
import { recut, type Cutter } from "./cut";
import { HEIGHTS } from "./heights";
import { gather } from "./leftover";
import type { Piece, Pieces } from "./pieces";
import { regain } from "./regain";
import { heed, reclaim } from "./slips";

/**
 * With a thick pen or in joined writing whole words run together, and then the matching has nothing to hold on to: it
 * takes "dozen" for one letter and leaves the rest out. But the gaps between the words are still there, and it is known
 * how wide each word should be. So words are paired up with stretches of ink first, their letters are spread out over the
 * ink by their usual widths, and the cutting network does the rest. A word is done over only if the reader likes it better.
 */
export const WORDS = {
  /** Words whose letters cost more than this on average are tried again. A letter that is read well costs about -4, a missing one 4.6. */
  bad: -1.5,
  /** What the new cut must be better by, for the whole word. */
  gain: 0.5,
  /** How far a word's width may be from the usual, as a logarithm, and what gaps cost that are too wide for a word or too narrow between two. */
  width: 0.28, gap: 9,
  /** Leaving out a word, and a stretch of ink for each usual height of its width. */
  word: 7, ink: 4,
  /** A letter that was read with certainty speaks for its word and against any other. */
  sure: 0.5, says: 2,
  /** Times the network goes over a word. */
  rounds: 2,
};
type Word = { from: number; to: number; /** Usual width in heights of a small x. */ wide: number };
/** Ink without a gap on one row of writing. The width is measured with the lean taken out. */
type Stretch = { x0: number; x1: number; ids: number[]; sure: number[] };

/** Usual space between two letters of a word, in heights of a small x. */
const SPACE = 0.28;
const wideOf = (cls: number) => (cls < 0 ? 1 : Math.max(0.15, HEIGHTS[cls][2]));

/** What a letter costs with these answers of the reader, on the scale of the matching, but never more than a letter that is not there. */
const costOf = (m: Pick<Match, "chance" | "whole" | "place">) => Math.min(PRICE.letter, PRICE.bonus * Math.log(Math.max(0.01, 1 - m.whole)) - Math.log(Math.max(Math.exp(-PRICE.floor), m.chance)) - PRICE.place * Math.log(Math.max(1e-6, m.place)));

type Cut = { pieces: Pieces; alignment: Alignment };
/** Everything the cutting network can do for a page: first the words that did not come apart at all, then the letters whose ink went to another row, then every letter once more with all that is around it. */
export function cutAnew(p: Pieces, a: Alignment, text: Text, cutter: Cutter, look: (p: Pieces) => Look, pen: number, size: number): Cut {
  const { pieces, alignment } = byWords(p, onlyText(a), text, cutter, look, pen, size);
  const cut = recut(pieces, regain(pieces, alignment, text, look(pieces), pen, size), text, cutter, look, pen, size);
  const see = look(cut.pieces);
  return { pieces: cut.pieces, alignment: gather(cut.pieces, reclaim(cut.pieces, heed(cut.pieces, cut.alignment, text, see), text, see, size), text, see, pen, size) };
}

function byWords(p: Pieces, a: Alignment, text: Text, cutter: Cutter, look: (p: Pieces) => Look, pen: number, size: number): Cut {
  const { chars } = text, owner = new Int32Array(p.list.length + 1).fill(-1), sure = (m: Match) => m.chance * m.whole * m.place >= WORDS.sure, { lo, hi } = upright(p);
  a.matches.forEach((m, i) => m.pieces.forEach((q) => (owner[q] = i)));
  // Which line of the text each row of writing holds, going by the letters found there.
  const rows = Array.from({ length: p.lines }, (_, row) => {
    const mine = a.matches.filter((m) => m.line === row), votes = new Map<number, number>();
    for (const m of mine) votes.set(chars[m.at].line, (votes.get(chars[m.at].line) ?? 0) + Math.max(0, 0.5 - costOf(m)));
    const [best, all] = [[...votes].sort((x, y) => y[1] - x[1])[0], [...votes.values()].reduce((s, v) => s + v, 0)];
    return { line: best && best[1] > 3 && best[1] > 0.6 * all ? best[0] : -1, ats: mine.filter(sure).map((m) => m.at) };
  });
  // Where too little can be read, the rows above and below tell which line it must be.
  rows.forEach((r, row) => {
    if (r.line >= 0) return;
    const up = rows.slice(0, row).findLastIndex((q) => q.line >= 0), low = rows.findIndex((q, i) => i > row && q.line >= 0);
    if (up >= 0 && low >= 0 && rows[low].line - rows[up].line === low - up) r.line = rows[up].line + row - up;
  });
  // A row with hardly a readable letter stands as far below its middle as the others do, and is as high.
  const known = a.lines.flatMap((l, row) => (l.sure ? [{ row, xh: l.xHeight, off: l.base(p.w / 2) - p.middles[row](p.w / 2) }] : [])), off = median(known.map((k) => k.off)), xHeight = median(known.map((k) => k.xh)), lines = a.lines.map((l, row) => (l.sure ? l : known.length ? { base: (x: number) => p.middles[row](x) + off, xHeight, sure: false } : null));
  const done: { ids: Set<number>; row: number; matches: Match[]; pieces: Pieces; X: number; Y: number; out: Set<number> }[] = [];
  rows.forEach((r, row) => {
    const line = lines[row];
    if (r.line < 0 || !line) return;
    // A line that was broken in two is shared by its rows.
    const there = (q: (typeof rows)[0]) => (q.line === r.line ? q.ats.filter((at) => chars[at].line === r.line) : []), before = Math.max(-1, ...rows.slice(0, row).flatMap(there)), after = Math.min(Infinity, ...rows.slice(row + 1).flatMap(there)), words: Word[] = [];
    chars.forEach((c, i) => {
      if (c.line !== r.line) return;
      if (c.space || !words.length) words.push({ from: i, to: i, wide: wideOf(c.cls) });
      else (words[words.length - 1].to = i), (words[words.length - 1].wide += SPACE + wideOf(c.cls));
    });
    const some = words.filter((q) => q.from > before && q.to < after), ink = stretches(p, row, size, lo, hi);
    for (const m of a.matches) if (m.line === row && sure(m)) {
      const home = ink.find((s) => s.ids.includes(m.pieces.reduce((x, y) => (p.list[y - 1].size > p.list[x - 1].size ? y : x))));
      home?.sure.push(m.at);
    }
    for (const { word, ids } of pair(some, ink, size, line.xHeight)) {
      const has = new Set(ids), mine = (m: Match) => {
        let own = 0, all = 0;
        for (const q of m.pieces) (all += p.list[q - 1].size), has.has(q) && (own += p.list[q - 1].size);
        return own > 0.5 * all;
      };
      // The word's own letters wherever they were found, and letters of other words that sit in its ink.
      const letters = a.matches.map((m, i) => ({ m, i })).filter(({ m }) => (m.at >= word.from && m.at <= word.to && m.line === row) || mine(m)), n = word.to - word.from + 1, own = new Set(letters.filter(({ m }) => m.at >= word.from && m.at <= word.to).map(({ m }) => m.at)), strange = letters.filter(({ m }) => m.at < word.from || m.at > word.to).length;
      const old = letters.reduce((s, { m }) => s + costOf(m), 0) + (n - own.size) * PRICE.letter;
      if (old <= WORDS.bad * (n + strange)) continue;
      const fresh = spread(p, ids, word, text, line, row, cutter, look, pen, size);
      const now = fresh.matches.reduce((s, m) => s + costOf(m), 0) + (n - fresh.matches.length + strange) * PRICE.letter;
      if (now < old - WORDS.gain) done.push({ ids: has, row, ...fresh, out: new Set(letters.map(({ i }) => i)) });
    }
  });
  return done.length ? merge(p, a, done) : { pieces: p, alignment: a };
}

/** How far each piece reaches to the left and right when the writing stands upright. */
function upright({ map, w, h, list, lean, middles }: Pieces) {
  const lo = new Float32Array(list.length + 1).fill(Infinity), hi = new Float32Array(list.length + 1).fill(-Infinity), mid = Float32Array.from(list, (q) => middles[q.line]?.((q.x0 + q.x1) / 2) ?? 0);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const id = map[i];
    if (!id) continue;
    const c = x + lean * (y - mid[id - 1]);
    if (c < lo[id]) lo[id] = c;
    if (c > hi[id]) hi[id] = c;
  }
  return { lo, hi };
}

function stretches(p: Pieces, row: number, size: number, lo: Float32Array, hi: Float32Array): Stretch[] {
  const mine = p.list.filter((q) => q.line === row), out: Stretch[] = [];
  // Dots and accents drift to the side, so they neither join two words nor part them.
  const dot = (q: Piece) => q.y1 - q.y0 < 0.5 * size && q.x1 - q.x0 < 0.7 * size && q.y1 < p.middles[row]((q.x0 + q.x1) / 2) - 0.1 * size;
  for (const q of mine.filter((q) => !dot(q)).sort((x, y) => lo[x.id] - lo[y.id])) {
    const last = out[out.length - 1];
    if (last && lo[q.id] <= last.x1 + 0.03 * size) (last.x1 = Math.max(last.x1, hi[q.id])), last.ids.push(q.id);
    else out.push({ x0: lo[q.id], x1: hi[q.id], ids: [q.id], sure: [] });
  }
  for (const q of mine.filter(dot)) {
    const x = (lo[q.id] + hi[q.id]) / 2, far = (s: Stretch) => Math.max(s.x0 - x, x - s.x1, 0), near = out.reduce<Stretch | null>((m, s) => (!m || far(s) < far(m) ? s : m), null);
    if (near && far(near) < 0.3 * size) near.ids.push(q.id);
    else out.push({ x0: lo[q.id], x1: hi[q.id], ids: [q.id], sure: [] });
  }
  return out.sort((x, y) => x.x0 - y.x0);
}

/** Pairs up words and stretches of ink from left to right: the cheapest way by widths, gaps and the letters that are certain. */
function pair(words: Word[], ink: Stretch[], size: number, xh: number): { word: Word; ids: number[] }[] {
  const n = words.length, m = ink.length;
  if (!n || !m) return [];
  const gaps = ink.slice(1).map((s, j) => s.x0 - ink[j].x1), wide = [...gaps].sort((x, y) => y - x);
  // With all words there, the widest gaps are those between them; the border lies between the last of these and the next.
  const border = wide.length >= n - 1 ? Math.max(0.12 * size, ((wide[n - 2] ?? 0.6 * size) + (wide[n - 1] ?? 0)) / 2) : 0.3 * size, inside = gaps.filter((g) => g < border).reduce((s, g) => s + g, 0), total = ink.reduce((s, q) => s + q.x1 - q.x0, 0) + inside;
  // How wide this person writes, going by the whole row, but nobody writes twice as wide or half as wide as usual.
  const scale = Math.max(0.6, Math.min(1.7, total / (xh * words.reduce((s, q) => s + q.wide, 0))));
  const W = m + 1, cost = new Float64Array((n + 1) * W).fill(Infinity), back = new Int32Array((n + 1) * W);
  cost[0] = 0;
  const set = (to: number, v: number, how: number) => {
    if (v < cost[to]) (cost[to] = v), (back[to] = how);
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const c = cost[i * W + j];
    if (c === Infinity) continue;
    if (i < n) set((i + 1) * W + j, c + WORDS.word, -1);
    if (j < m) set(i * W + j + 1, c + 0.5 + (WORDS.ink * (ink[j].x1 - ink[j].x0)) / size + WORDS.says * ink[j].sure.length, 0);
    if (i === n) continue;
    const { from, to, wide } = words[i];
    let v = c + (j ? (WORDS.gap * Math.max(0, border - gaps[j - 1])) / size : 0);
    for (let k = j; k < m && k < j + 16; k++) {
      if (k > j) v += (WORDS.gap * Math.max(0, gaps[k - 1] - border)) / size;
      for (const at of ink[k].sure) v += at >= from && at <= to ? -WORDS.says : WORDS.says;
      const off = Math.log((ink[k].x1 - ink[j].x0 + 1) / (wide * scale * xh)) / WORDS.width;
      if (off > 4) break;
      set((i + 1) * W + k + 1, v + 0.5 * Math.min(16, off * off), k - j + 1);
    }
  }
  const out: { word: Word; ids: number[] }[] = [];
  for (let i = n, j = m; i > 0 || j > 0; ) {
    const b = back[i * W + j];
    if (b < 0) i--;
    else if (b === 0) j--;
    else {
      out.push({ word: words[i - 1], ids: ink.slice(j - b, j).flatMap((s) => s.ids) });
      i--, (j -= b);
    }
  }
  return out;
}

/** Spreads the letters of a word over its ink by their usual widths and lets the network cut them out, on a little page of their own. */
function spread(p: Pieces, ids: number[], word: Word, text: Text, line: LineSize, row: number, cutter: Cutter, look: (p: Pieces) => Look, pen: number, size: number): { matches: Match[]; pieces: Pieces; X: number; Y: number } {
  const chars = text.chars.slice(word.from, word.to + 1), n = chars.length, b = boxOf(p, ids), pad = Math.ceil(1.4 * size), X = Math.max(0, b.x0 - pad), Y = Math.max(0, b.y0 - pad), w = Math.min(p.w, b.x1 + pad) - X, h = Math.min(p.h, b.y1 + pad) - Y, has = new Uint8Array(p.list.length + 1);
  for (const i of ids) has[i] = 1;
  const mid = p.middles[row]((b.x0 + b.x1) / 2), map = new Int32Array(w * h), up = (x: number, y: number) => x + X + p.lean * (y + Y - mid), profile = new Map<number, number>();
  let lo = Infinity, hi = -Infinity;
  const each = (go: (at: number, x: number, y: number) => void) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (has[p.map[(y + Y) * p.w + x + X]]) go(y * w + x, x, y);
  };
  each((_, x, y) => {
    const c = Math.round(up(x, y));
    profile.set(c, (profile.get(c) ?? 0) + 1), (lo = Math.min(lo, c)), (hi = Math.max(hi, c));
  });
  // The borders between the letters go to the thinnest place nearby.
  const borders: number[] = [];
  for (let j = 0, sum = 0; j < n - 1; j++) {
    sum += wideOf(chars[j].cls);
    const want = lo + ((hi - lo) * (sum + SPACE * (j + 0.5))) / word.wide;
    let best = want, least = Infinity;
    for (let c = Math.ceil(want - 0.22 * size); c <= want + 0.22 * size; c++) {
      const v = (profile.get(c) ?? 0) / pen + (5 * Math.abs(c - want)) / size;
      if (v < least) [least, best] = [v, c];
    }
    borders.push(j ? Math.max(best, borders[j - 1] + 1) : best);
  }
  const list: Piece[] = [...chars, null].map((_, i) => ({ id: i + 1, line: 0, x0: w, y0: h, x1: 0, y1: 0, size: 0, mid: 0, prev: 0, next: 0 })), put = (at: number, x: number, y: number, id: number) => {
    const q = list[id - 1];
    map[at] = id, q.size++, q.x0 = Math.min(q.x0, x), q.y0 = Math.min(q.y0, y), q.x1 = Math.max(q.x1, x), q.y1 = Math.max(q.y1, y);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const id = p.map[(y + Y) * p.w + x + X];
    if (!id) continue;
    let k = n;
    if (has[id]) for (k = 0; k < n - 1 && up(x, y) >= borders[k]; ) k++;
    put(y * w + x, x, y, k + 1);
  }
  // Pieces need numbers without a hole, so letters that got no ink are left out.
  const kept = list.filter((q) => q.size), to = new Int32Array(n + 2);
  kept.forEach((q, i) => (to[q.id] = i + 1));
  for (let i = 0; i < map.length; i++) map[i] = to[map[i]];
  const own: Text = { chars: chars.map((c, i) => ({ ...c, space: i === 0 })) }, here: LineSize = { ...line, base: (x) => line.base(x + X) - Y };
  let pieces: Pieces = { map, w, h, lines: 1, lean: p.lean, middles: [(x) => p.middles[row](x + X) - Y], list: kept.map((q, i) => ({ ...q, id: i + 1 })) };
  let alignment: Alignment = { lines: [here], cost: 0, left: [], matches: chars.flatMap((c, i): Match[] => (to[i + 1] ? [{ at: i, ch: c.ch, pieces: [to[i + 1]], line: 0, chance: 0, whole: 0, place: 0, belief: 0 }] : [])) };
  for (let k = 0; k < WORDS.rounds; k++) {
    ({ pieces, alignment } = recut(pieces, alignment, own, cutter, look, pen, size, -Infinity));
    alignment.matches = alignment.matches.filter((m) => m.pieces.length);
  }
  const { matches } = alignment, rows = matches.length ? look(pieces)(matches.map((m) => m.pieces)) : new Float32Array(0), wide = rows.length / Math.max(1, matches.length);
  return { pieces, X, Y, matches: matches.map((m, k) => {
    const { chance, whole, place } = weigh(rows.subarray(k * wide, (k + 1) * wide), boxOf(pieces, m.pieces), own.chars[m.at].cls, here);
    return { ...m, at: m.at + word.from, line: row, chance, whole, place, belief: chance * whole };
  }) };
}

/** Puts the words that were done over back on the page. */
function merge(p: Pieces, a: Alignment, done: { ids: Set<number>; row: number; matches: Match[]; pieces: Pieces; X: number; Y: number; out: Set<number> }[]): Cut {
  const gone = new Set(done.flatMap((d) => [...d.ids])), out = new Set(done.flatMap((d) => [...d.out])), to = new Int32Array(p.list.length + 1), list: Piece[] = [], map = new Int32Array(p.map.length);
  for (const q of p.list) if (!gone.has(q.id)) list.push({ ...q, id: (to[q.id] = list.length + 1) });
  for (const q of list) (q.prev = to[q.prev]), (q.next = to[q.next]);
  for (let i = 0; i < map.length; i++) map[i] = to[p.map[i]];
  let matches = a.matches.filter((_, i) => !out.has(i)).map((m) => ({ ...m, pieces: m.pieces.map((q) => to[q]).filter(Boolean) })).filter((m) => m.pieces.length);
  for (const { ids, row, matches: fresh, pieces, X, Y } of done) {
    const number = new Int32Array(pieces.list.length + 1);
    for (let y = 0; y < pieces.h; y++) for (let x = 0; x < pieces.w; x++) {
      const id = pieces.map[y * pieces.w + x], at = (y + Y) * p.w + x + X;
      // Ink of the words around it was only there to be seen.
      if (!id || !ids.has(p.map[at])) continue;
      if (!number[id]) list.push({ id: (number[id] = list.length + 1), line: row, x0: p.w, y0: p.h, x1: 0, y1: 0, size: 0, mid: 0, prev: 0, next: 0 });
      const q = list[(map[at] = number[id]) - 1];
      q.x0 = Math.min(q.x0, x + X), q.y0 = Math.min(q.y0, y + Y), q.x1 = Math.max(q.x1, x + X), q.y1 = Math.max(q.y1, y + Y), (q.mid = (q.mid * q.size + x + X) / (q.size + 1)), q.size++;
    }
    const mine = fresh.map((m) => ({ ...m, pieces: m.pieces.map((q) => number[q]).filter(Boolean) })).filter((m) => m.pieces.length), k = matches.findIndex((m) => m.line > row || (m.line === row && m.at > fresh[0].at));
    matches = k < 0 ? [...matches, ...mine] : [...matches.slice(0, k), ...mine, ...matches.slice(k)];
  }
  const owned = new Set(matches.flatMap((m) => m.pieces));
  return { pieces: { ...p, map, list }, alignment: { ...a, matches, left: list.filter((q) => !owned.has(q.id)).map((q) => q.id) } };
}
