import { PRICE, boxOf, weigh, type Alignment, type Look, type Match, type Text } from "./align";
import type { Pieces } from "./pieces";

export const REGAIN = {
  /** What the page must be better by, on the scale of the matching, where leaving out a letter costs 4.6. */
  gain: 0.6,
  /** At the end of a row there is a neighbour on one side only: how far the letter may be from it, in usual heights for each letter that is not there. */
  reach: 3,
  /** Pieces that are tried for one gap, and how many of them may make up a letter. */
  pieces: 12, parts: 4,
};

/**
 * Every piece of ink was given to one row of writing before anything was read. Quotation marks written high up went to the
 * row above, commas to the row below, and there nobody wanted them. But a letter that was not found has its place: between
 * its neighbours in the text. Ink that lies there and that no letter wanted, whichever row it was given to, is shown to the
 * reader. So is ink there that a letter of another row took as one part of several: a 3 with an apostrophe hanging from it.
 */
export function regain(p: Pieces, a: Alignment, text: Text, look: Look, pen: number, size: number): Alignment {
  const { chars } = text, free = new Set(a.left.filter((i) => p.list[i - 1].size >= 0.3 * pen * pen)), matches = a.matches.map((m) => ({ ...m }));
  const has = new Set(matches.map((m) => m.at)), beside = new Map(matches.map((m) => [`${m.at} ${m.line}`, m])), owner = new Map(matches.flatMap((m) => (m.pieces.length > 1 ? m.pieces.map((i) => [i, m] as const) : []))), fresh: Match[] = [];
  for (let from = 0; from < chars.length; from++) {
    if (has.has(from)) continue;
    let to = from;
    while (to + 1 < chars.length && chars[to + 1].line === chars[from].line && !has.has(to + 1)) to++;
    const same = (at: number) => chars[at]?.line === chars[from].line;
    // The row, or the rows, in which the letters next to the gap were found.
    for (const row of new Set(matches.filter((m) => same(m.at) && (m.at === from - 1 || m.at === to + 1)).map((m) => m.line))) {
      const line = a.lines[row], before = same(from - 1) ? beside.get(`${from - 1} ${row}`) : undefined, after = same(to + 1) ? beside.get(`${to + 1} ${row}`) : undefined, reach = REGAIN.reach * size * (to - from + 1);
      if (!(line.xHeight < Infinity) || (same(from - 1) && same(to + 1) && !(before && after))) continue;
      const x0 = before ? boxOf(p, before.pieces).x1 : boxOf(p, after!.pieces).x0 - reach, x1 = after ? boxOf(p, after.pieces).x0 : boxOf(p, before!.pieces).x1 + reach;
      const near = [...free, ...[...owner].flatMap(([i, m]) => (m.line !== row ? [i] : []))].map((i) => p.list[i - 1]).filter((q) => {
        const x = (q.x0 + q.x1) / 2, up = (line.base(x) - (q.y0 + q.y1) / 2) / line.xHeight;
        return x > x0 && x < x1 && up > -1.2 && up < 2.6;
      }).sort((q, r) => r.size - q.size).slice(0, REGAIN.pieces).sort((q, r) => q.x0 - r.x0);
      // Pieces side by side, among those that are free and then among all: a scrap of the 3 may lie between two quotation marks.
      const runs = [near.filter((q) => free.has(q.id)), near].flatMap((some) => some.flatMap((_, i) => Array.from({ length: Math.min(REGAIN.parts, some.length - i) }, (_, n) => some.slice(i, i + n + 1).map((q) => q.id).sort((x, y) => x - y))));
      const groups = [...new Map(runs.map((ids) => [String(ids), ids])).values()];
      // What each letter that has to give something keeps. It must keep something.
      const tries = groups.map((pieces) => ({ pieces, from: [...new Set(pieces.flatMap((i) => owner.get(i) ?? []))].map((m) => ({ m, rest: m.pieces.filter((i) => !pieces.includes(i)) })) })).filter((t) => t.from.every((g) => g.rest.length));
      if (!tries.length) continue;
      const asked = tries.flatMap((t) => [t.pieces, ...t.from.flatMap((g) => [g.m.pieces, g.rest])]), rows = look(asked), n = rows.length / asked.length;
      let k = 0;
      const seen = (ids: number[], at: number, of: number) => weigh(rows.subarray(k * n, ++k * n), boxOf(p, ids), chars[at].cls, a.lines[of]);
      const found = tries.flatMap((t) => {
        const mine = k++, b = boxOf(p, t.pieces), rests = t.from.map((g) => ({ ...g, was: seen(g.m.pieces, g.m.at, g.m.line), now: seen(g.rest, g.m.at, g.m.line) })), loss = rests.reduce((s, g) => s + g.now.cost - g.was.cost, 0), out: { at: number; x: number; pieces: number[]; gain: number; as: ReturnType<typeof weigh>; rests: typeof rests }[] = [];
        for (let at = from; at <= to; at++) if (chars[at].cls >= 0) {
          const as = weigh(rows.subarray(mine * n, (mine + 1) * n), b, chars[at].cls, line);
          out.push({ at, x: (b.x0 + b.x1) / 2, pieces: t.pieces, gain: PRICE.letter - as.cost - loss, as, rests });
        }
        return out;
      }).filter((t) => t.gain > REGAIN.gain).sort((s, t) => t.gain - s.gain), got: typeof found = [];
      const gave = new Set<Match>();
      for (const t of found) {
        if (t.pieces.some((i) => !free.has(i) && !owner.has(i)) || t.rests.some((g) => gave.has(g.m)) || got.some((g) => g.at === t.at || g.at < t.at !== g.x < t.x)) continue;
        got.push(t), t.pieces.forEach((i) => (free.delete(i), owner.delete(i))), has.add(t.at);
        for (const { m, rest, now } of t.rests) gave.add(m), Object.assign(m, { pieces: rest, chance: now.chance, whole: now.whole, place: now.place });
        fresh.push({ at: t.at, ch: chars[t.at].ch, pieces: t.pieces, line: row, chance: t.as.chance, whole: t.as.whole, place: t.as.place, belief: t.as.chance });
      }
    }
    from = to;
  }
  if (!fresh.length) return a;
  const used = new Set(fresh.flatMap((m) => m.pieces));
  // Each next to its neighbour, as the gaps between letters are measured from one to the next.
  for (const m of fresh) {
    const i = matches.findLastIndex((o) => o.line === m.line && o.at < m.at);
    matches.splice(i < 0 ? matches.findIndex((o) => o.line === m.line) : i + 1, 0, m);
  }
  return { ...a, matches, left: a.left.filter((i) => !used.has(i)) };
}
