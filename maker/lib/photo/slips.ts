import { boxOf, weigh, type Alignment, type Look, type Match, type Text } from "./align";
import { NOT_A_LETTER } from "./classes";
import type { Pieces } from "./pieces";

/** `odd`: below this chance a letter does not look like its character at all. `firm`: from here on the reader is certain that it is another one. */
export const SLIP = { odd: 0.03, firm: 0.8, fine: 0.4 };

/**
 * People make slips when they copy: two letters of the alphabet change places, "jumped" comes instead of "jumps". The matching
 * believes the text, so that ink would become the wrong character. Where the reader is certain that a letter is another one,
 * it goes to that character if nothing better is there, or away if its own character has a better writing. If neither is so,
 * the reader may be mistaken about an unusual hand: then the letter stays and the app asks.
 */
export function heed(p: Pieces, a: Alignment, text: Text, look: Look): Alignment {
  const doubted = a.matches.filter((m) => m.chance < SLIP.odd && text.chars[m.at].cls >= 0);
  if (!doubted.length) return a;
  const rows = look(doubted.map((m) => m.pieces)), answers = rows.length / doubted.length, says = new Map<Match, { cls: number; row: Float32Array }>();
  doubted.forEach((m, k) => {
    const row = rows.subarray(k * answers, (k + 1) * answers);
    let cls = 0;
    for (let c = 1; c < NOT_A_LETTER; c++) if (row[c] > row[cls]) cls = c;
    if (row[cls] >= SLIP.firm) says.set(m, { cls, row });
  });
  if (!says.size) return a;
  const good = new Set(a.matches.filter((m) => m.chance >= SLIP.fine && !says.has(m)).map((m) => m.ch)), out = new Set<Match>(), now = new Map<Match, Match>();
  for (const [m, { cls, row }] of says) {
    const at = text.chars.findIndex((c) => c.cls === cls), ch = text.chars[at]?.ch, seen = ch && weigh(row, boxOf(p, m.pieces), cls, a.lines[m.line]);
    // The place on the line has to fit too: an o is no O.
    if (seen && !good.has(ch) && seen.place > 0.2) now.set(m, { ...m, at, ch, chance: seen.chance, whole: seen.whole, place: seen.place, belief: seen.chance }), good.add(ch);
    else if (good.has(m.ch)) out.add(m);
    else now.set(m, { ...m, odd: true });
  }
  return { ...a, matches: a.matches.filter((m) => !out.has(m)).map((m) => now.get(m) ?? m), left: [...a.left, ...[...out].flatMap((m) => m.pieces)].sort((x, y) => x - y) };
}
