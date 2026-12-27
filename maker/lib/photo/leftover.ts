import { boxOf, weigh, type Alignment, type Look, type Match, type Text } from "./align";
import type { Piece, Pieces } from "./pieces";

/** Characters of several parts, whose parts may lie further away. */
const PARTS = "ij!?:;%=\"áéíóúüñÁÉÍÓÚÜÑ";
export const LEFT = {
  /** How far a leftover may be from its letter, in usual heights, and for the parts of i, j, ! and the like. */
  near: 0.35, part: 0.8,
  /** What the letter must gain by it, as a logarithm: hardly anything, but more where a neighbour is missing, as the leftover may be that one. */
  least: 0.02, missing: 0.4,
  /** Some people put a dot over a capital J. The reader hardly knows that, so the J may even lose this much by it. */
  dotted: 3,
  /** Around a letter that stands alone, like those of the alphabet, there is nothing else it could belong to. Then the letter may lose this much by it. */
  alone: 2,
  /** From this size on, in squares of the pen's width, and up to this distance a leftover without a letter makes its neighbour doubtful. */
  big: 1.5, close: 0.15,
};

/**
 * The whole text is known, so ink that no letter wanted is a sign that something is wrong right there: the tail of a j that
 * a printed line cut off, or a dot that drifted to the next row. It goes to the letter next to it if that still reads as
 * well. Otherwise the app asks about that letter.
 */
export function gather(p: Pieces, a: Alignment, text: Text, look: Look, pen: number, size: number): Alignment {
  const matches = a.matches.map((m) => ({ ...m })), owner = new Map<number, Match>(), here = new Set(matches.map((m) => m.at)), sum = (row: Float32Array, m: Match, ids: number[]) => weigh(row, boxOf(p, ids), text.chars[m.at].cls, a.lines[m.line]);
  for (const m of matches) for (const i of m.pieces) owner.set(i, m);
  let left = a.left.filter((i) => p.list[i - 1].size >= 0.3 * pen * pen);
  const gone = new Set<number>(), worth = ({ chance, whole, place }: Pick<Match, "chance" | "whole" | "place">) => Math.log(chance + 0.02) + Math.log(whole + 0.02) + 0.5 * Math.log(place + 0.05);
  /** Whether a piece is as big as a dot and stands right above this box. */
  const dots = (q: Piece, b: ReturnType<typeof boxOf>) => q.size > 0.5 * pen * pen && Math.max(q.x1 - q.x0, q.y1 - q.y0) < 2.5 * pen && q.y1 < b.y0 + 0.5 * pen && q.x1 > b.x0 - pen && q.x0 < b.x1 + pen;
  /** Whether a letter next to this one in the text was not found. */
  const lone = (m: Match) => [m.at - 1, m.at + 1].some((q) => text.chars[q]?.line === text.chars[m.at].line && !here.has(q));
  /** Whether letters are missing in the row of a piece, right where it stands. */
  const gap = (q: Piece) => {
    const row = matches.filter((m) => m.line === q.line).map((m) => ({ at: m.at, x: (boxOf(p, m.pieces).x0 + boxOf(p, m.pieces).x1) / 2 })), x = (q.x0 + q.x1) / 2, before = row.filter((m) => m.x < x).reduce((n, m) => Math.max(n, m.at), -1), after = row.filter((m) => m.x > x).reduce((n, m) => Math.min(n, m.at), Infinity);
    return before >= 0 && after < Infinity && after - before > 1;
  };
  for (let round = 0; round < 3 && left.length; round++) {
    const seen = new Map(left.map((q) => [q, around(p, p.list[q - 1], owner, size)])), tries = new Map<string, { ids: number[]; m: Match }>();
    // A tail often comes in several bits, which only make sense together.
    for (const q of left) {
      const all = [q];
      for (const i of all) for (const o of seen.get(i)!.marks) if (seen.has(o) && !all.includes(o)) all.push(o);
      for (const ids of all.length > 1 ? [[q], all] : [[q]]) for (const m of new Set(ids.flatMap((i) => [...seen.get(i)!.letters.keys()]))) if (text.chars[m.at].cls >= 0) {
        const sorted = [...ids].sort((x, y) => x - y);
        tries.set(`${m.at} ${sorted}`, { ids: sorted, m });
      }
    }
    if (!tries.size) break;
    /** Whether a letter has a space on both sides, and these pieces are near no other. */
    const alone = (m: Match, ids: number[]) => text.chars[m.at].space && (text.chars[m.at + 1]?.space ?? true) && ids.every((i) => seen.get(i)!.letters.size === 1);
    const list = [...tries.values()], rows = look(list.flatMap(({ ids, m }) => [m.pieces, [...m.pieces, ...ids].sort((x, y) => x - y)])), n = rows.length / list.length / 2;
    const gains = list.map(({ ids, m }, k) => {
      const was = sum(rows.subarray(2 * k * n, (2 * k + 1) * n), m, m.pieces), now = sum(rows.subarray((2 * k + 1) * n, (2 * k + 2) * n), m, [...m.pieces, ...ids]);
      // Next to a letter that was not found, the leftover may be that letter.
      const dotted = m.ch === "J" && ids.length === 1 && dots(p.list[ids[0] - 1], boxOf(p, m.pieces)), full = ids.every((i) => !gap(p.list[i - 1]));
      return { ids, m, now, gain: worth(now) - worth(was), least: dotted ? -LEFT.dotted : full && alone(m, ids) ? -LEFT.alone : full && !lone(m) ? LEFT.least : LEFT.missing };
    }).filter((g) => g.gain > g.least).sort((x, y) => y.gain - x.gain);
    let some = false;
    const busy = new Set<Match>();
    for (const g of gains) {
      if (g.ids.some((i) => owner.has(i)) || busy.has(g.m)) continue;
      g.m.pieces = [...g.m.pieces, ...g.ids].sort((x, y) => x - y);
      Object.assign(g.m, { chance: g.now.chance, whole: g.now.whole, place: g.now.place });
      busy.add(g.m), (some = true);
      for (const i of g.ids) owner.set(i, g.m), gone.add(i);
    }
    left = left.filter((q) => !gone.has(q));
    if (!some) break;
  }
  for (const q of left) {
    const b = p.list[q - 1];
    if (b.size < LEFT.big * pen * pen) continue;
    for (const [m, far] of around(p, b, owner, size).letters) if (far <= LEFT.close * size) m.odd = true;
  }
  return { ...a, matches, left: a.left.filter((i) => !gone.has(i)) };
}

/** The letters around a piece and how far away they are, and the other pieces right next to it. */
function around(p: Pieces, q: Piece, owner: Map<number, Match>, size: number): { letters: Map<Match, number>; marks: Set<number> } {
  const R = Math.round(LEFT.near * size), x0 = Math.max(0, q.x0 - R), y0 = Math.max(0, q.y0 - R), w = Math.min(p.w - 1, q.x1 + R) - x0 + 1, h = Math.min(p.h - 1, q.y1 + R) - y0 + 1, seen = new Uint8Array(w * h), out = new Map<Match, number>(), marks = new Set<number>();
  let edge: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.map[(y + y0) * p.w + x + x0] === q.id) (seen[y * w + x] = 1), edge.push(y * w + x);
  for (let far = 1; far <= R && edge.length; far++) {
    const next: number[] = [];
    for (const i of edge) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const x = (i % w) + u, y = ((i / w) | 0) + v, j = y * w + x;
      if (x < 0 || y < 0 || x >= w || y >= h || seen[j]) continue;
      seen[j] = 1;
      const id = p.map[(y + y0) * p.w + x + x0], m = owner.get(id);
      if (id && !m && far <= 4) marks.add(id);
      if (m && !out.has(m)) out.set(m, far);
      next.push(j);
    }
    edge = next;
  }
  // The dots of i and j, and of ! and ?, stand over or under their stroke.
  if (Math.max(q.y1 - q.y0, q.x1 - q.x0) < 0.5 * size) for (const m of new Set(owner.values())) {
    if (out.has(m) || !PARTS.includes(m.ch)) continue;
    const b = boxOf(p, m.pieces), dx = Math.max(0, b.x0 - q.x1, q.x0 - b.x1), dy = Math.max(0, b.y0 - q.y1, q.y0 - b.y1);
    if (dx < 0.4 * size && dy < LEFT.part * size) out.set(m, Math.hypot(dx, dy));
  }
  return { letters: out, marks };
}
