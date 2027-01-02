import { boxOf, weigh, type Alignment, type Look, type Match, type Text } from "./align";
import { CLASSES, NOT_A_LETTER } from "./classes";
import type { Pieces } from "./pieces";

/**
 * `odd`: below this chance a letter does not look like its character at all. `firm`: from here on the reader is certain that
 * it is another one. `other` and `less`: a letter is its own capital when the reader gives the capital this much, and the
 * small one less than this part of it. `twice`: two neighbours have changed places when each looks this many times more
 * like the other. `mark`: a crossed-out letter is at least this high, in usual heights.
 */
export const SLIP = { odd: 0.03, firm: 0.8, fine: 0.4, other: 0.7, less: 0.25, twice: 2, mark: 0.5 };

const index = new Map<string, number>(CLASSES.map((c, i) => [c, i]));
/** The same letter in the other case, where the two have different shapes. */
const OTHER = CLASSES.map((c) => (/[a-z]/i.test(c) && !/[cosuvwxz]/i.test(c) ? index.get(c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase())! : -1));
/** Everything that is written like this character, for telling two neighbours apart. */
const LIKE = CLASSES.map((c, i) => [...new Set([i, index.get(c.toLowerCase()) ?? i, index.get(c.toUpperCase()) ?? i])]);

/**
 * People make slips when they copy: two letters of the alphabet change places, "jumped" comes instead of "jumps", a line
 * begins with a capital. The matching believes the text, so that ink would become the wrong character. Where the reader is
 * certain that a letter is another one, it goes to that character if nothing better is there, or away if its own character
 * has a better writing. If neither is so, the reader may be mistaken about an unusual hand: then the letter stays and the app asks.
 */
export function heed(p: Pieces, a: Alignment, text: Text, look: Look): Alignment {
  const clsOf = (m: Match) => text.chars[m.at].cls, doubted = a.matches.filter((m) => clsOf(m) >= 0);
  if (!doubted.length) return a;
  const rows = look(doubted.map((m) => m.pieces)), answers = rows.length / doubted.length, rowOf = new Map(doubted.map((m, k) => [m, rows.subarray(k * answers, (k + 1) * answers)])), says = new Map<Match, { cls: number; row: Float32Array }>();
  for (const [m, row] of rowOf) {
    let cls = 0;
    for (let c = 1; c < NOT_A_LETTER; c++) if (row[c] > row[cls]) cls = c;
    if (m.chance < SLIP.odd ? row[cls] >= SLIP.firm : cls === OTHER[clsOf(m)] && row[cls] >= SLIP.other && row[clsOf(m)] < SLIP.less * row[cls]) says.set(m, { cls, row });
  }
  const good = new Set(a.matches.filter((m) => m.chance >= SLIP.fine && !says.has(m)).map((m) => m.ch)), out = new Set<Match>(), now = new Map<Match, Match>();
  // U and V, or : and ; look so alike that neither is certain alone. But when each of two neighbours looks more like the other, they changed places.
  const sum = (m: Match, cls: number) => LIKE[cls].reduce((s, c) => s + rowOf.get(m)![c], 0), single = (m: Match) => text.chars[m.at].space && (text.chars[m.at + 1]?.space ?? true);
  a.matches.forEach((m, i) => {
    const n = a.matches[i + 1];
    if (!n || n.line !== m.line || n.at !== m.at + 1 || !single(m) || !single(n) || !rowOf.has(m) || !rowOf.has(n) || says.has(m) || says.has(n)) return;
    const [x, y] = [clsOf(m), clsOf(n)];
    if (sum(m, y) < SLIP.twice * sum(m, x) || sum(n, x) < SLIP.twice * sum(n, y) || sum(m, y) + sum(n, x) < 1) return;
    for (const [o, q] of [[m, n], [n, m]]) {
      const as = weigh(rowOf.get(o)!, boxOf(p, o.pieces), clsOf(q), a.lines[o.line]);
      now.set(o, { ...o, at: q.at, ch: q.ch, chance: as.chance, whole: as.whole, place: as.place, belief: as.chance, odd: true });
    }
  });
  if (!says.size && !now.size) return a;
  for (const [m, { cls, row }] of says) {
    const at = text.chars.findIndex((c) => c.cls === cls), ch = text.chars[at]?.ch, seen = ch && weigh(row, boxOf(p, m.pieces), cls, a.lines[m.line]);
    // The place on the line has to fit too: an o is no O.
    if (seen && !good.has(ch) && seen.place > 0.2) now.set(m, { ...m, at, ch, chance: seen.chance, whole: seen.whole, place: seen.place, belief: seen.chance }), good.add(ch);
    else if (good.has(m.ch)) out.add(m);
    else now.set(m, { ...m, odd: true });
  }
  return { ...a, matches: a.matches.filter((m) => !out.has(m)).map((m) => now.get(m) ?? m), left: [...a.left, ...[...out].flatMap((m) => m.pieces)].sort((x, y) => x - y) };
}

/**
 * In the rows of single letters nothing is left over when all went well. Someone who crossed out a wrong F and wrote E next
 * to it, or put the 0 behind the 9, leaves a whole mark that no letter wanted. If it is certainly a character that is still
 * missing, it becomes that one. If it is a better writing of the letter next to it, the two change roles. Otherwise the app asks about that letter.
 */
export function reclaim(p: Pieces, a: Alignment, text: Text, look: Look, size: number): Alignment {
  const { chars } = text, single = (at: number) => chars[at]?.space && (chars[at + 1]?.space ?? true), rows = a.lines.map((l, k) => {
    const mine = a.matches.filter((m) => m.line === k);
    return l.xHeight < Infinity && mine.length > 2 && mine.filter((m) => single(m.at)).length > 0.8 * mine.length;
  });
  const free = new Set(a.left), marks: number[][] = [];
  for (const i of a.left) {
    const q = p.list[i - 1];
    if (!rows[q.line] || (free.has(q.prev) && q.prev)) continue;
    const ids = [i];
    for (let n = q.next; n && free.has(n); n = p.list[n - 1].next) ids.push(n);
    const b = boxOf(p, ids);
    if (b.y1 - b.y0 >= SLIP.mark * size) marks.push(ids.sort((x, y) => x - y));
  }
  if (!marks.length) return a;
  const seen = look(marks), n = seen.length / marks.length, here = new Set(a.matches.map((m) => m.ch)), matches = a.matches.map((m) => ({ ...m })), used = new Set<number>();
  let back: number[] = [];
  marks.forEach((ids, k) => {
    const row = seen.subarray(k * n, (k + 1) * n), b = boxOf(p, ids), line = p.list[ids[0] - 1].line;
    let cls = 0;
    for (let c = 1; c < NOT_A_LETTER; c++) if (row[c] > row[cls]) cls = c;
    const lost = row[cls] >= SLIP.firm ? chars.findIndex((c, at) => LIKE[cls].includes(c.cls) && single(at) && !here.has(c.ch)) : -1, as = lost >= 0 ? weigh(row, b, chars[lost].cls, a.lines[line]) : null;
    if (as && as.place > 0.2) {
      const fresh: Match = { at: lost, ch: chars[lost].ch, pieces: ids, line, chance: as.chance, whole: as.whole, place: as.place, belief: as.chance * as.whole }, x = (b.x0 + b.x1) / 2, next = matches.findIndex((m) => m.line === line && boxOf(p, m.pieces).x0 > x), last = matches.findLastIndex((m) => m.line === line);
      matches.splice(next < 0 ? last + 1 : next, 0, fresh), here.add(fresh.ch), ids.forEach((i) => used.add(i));
      return;
    }
    // The letters right beside it: nearer than letters usually stand in such a row.
    for (const m of matches) {
      if (m.line !== line || clsOf(m) < 0 || ids.some((i) => used.has(i))) continue;
      const o = boxOf(p, m.pieces);
      if (Math.max(b.x0 - o.x1, o.x0 - b.x1) > 1.6 * size) continue;
      const w = weigh(row, b, clsOf(m), a.lines[line]);
      if (w.chance > SLIP.fine && w.place > 0.2 && w.chance * w.whole > 2 * m.chance * m.whole) (back = [...back, ...m.pieces]), ids.forEach((i) => used.add(i)), Object.assign(m, { pieces: ids, chance: w.chance, whole: w.whole, place: w.place, belief: w.chance * w.whole });
      m.odd = true;
    }
  });
  function clsOf(m: Match) { return chars[m.at].cls; }
  return { ...a, matches, left: [...a.left.filter((i) => !used.has(i)), ...back].sort((x, y) => x - y) };
}
