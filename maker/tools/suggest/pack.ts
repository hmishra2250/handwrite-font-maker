import { clamp, dist, median } from "@/lib/pen/geom";
import { TWINS } from "@/lib/suggest/guess";
import { boxOf, stretched, type Cloud, type Stretch } from "@/lib/suggest/stretch";
import { PARTS, zoneOf, ZONES } from "@/lib/suggest/styles";
import type { Vec } from "@/lib/types";
import type { Atlas } from "./atlas";
import { strokesOf } from "./register";

/**
 * Marks in running text: their size compared with these people's, and the height of their middle. In boxes of their own
 * people write small marks much larger and higher than between words.
 */
export const RUNNING: Record<string, [size: number, middle: number]> = {
  ".": [1, 0], ",": [0.52, -38], ";": [0.62, 95], ":": [0.7, 142], "'": [0.62, 568], "\"": [0.65, 570], "-": [0.75, 205], "!": [0.75, 322], "?": [0.8, 322],
  "(": [1, 300], ")": [0.95, 300], "%": [1, 300], "@": [0.9, 240], $: [0.9, 300], "€": [1, 300], "<": [0.9, 290], ">": [0.8, 290],
};
/** Characters many of these Spanish writers do in a way that would surprise others: a bar through q, f below the line, $ with two bars. Here the way with the least pen travel goes first. */
const PLAIN = "q$f";

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/**
 * Takes out what averaging leaves behind: little hooks at the ends of a stroke, and stems drawn up and down again that no
 * longer lie on one line and would fill in to a blot.
 */
function tidy(stroke: Vec[]): Vec[] {
  const turn = (a: Vec, b: Vec, c: Vec) => ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (dist(a, b) * dist(b, c) || 1);
  // An end that touches another part of the letter closes a bowl and stays.
  const trimmed = (s: Vec[]) => (s.length < 9 || s.slice(8).some((p) => dist(p, s[0]) < 45) ? s : s.slice([2, 1].find((k) => turn(s[0], s[k], s[k + 3]) < 0.4) ?? 0));
  const s = trimmed(trimmed(stroke).reverse()).reverse(), way = s.map((_, i) => s.slice(0, i).reduce((sum, p, k) => sum + dist(p, s[k + 1]), 0));
  const move = s.map((p, i): Vec => {
    const back = s.filter((q, j) => i > 0 && j > 0 && i + 1 < s.length && j + 1 < s.length && dist(p, q) < 0.22 * Math.abs(way[i] - way[j]) && turn(s[i - 1], s[i + 1], [s[i + 1][0] + s[j + 1][0] - s[j - 1][0], s[i + 1][1] + s[j + 1][1] - s[j - 1][1]]) < -0.7).sort((a, b) => dist(p, a) - dist(p, b))[0];
    const much = back ? clamp((75 - dist(p, back)) / 25, 0, 1) / 2 : 0;
    return back ? [much * (back[0] - p[0]), much * (back[1] - p[1])] : [0, 0];
  });
  return s.map(([x, y], i): Vec => { const near = move.slice(Math.max(0, i - 1), i + 2); return [x + mean(near.map((m) => m[0])), y + mean(near.map((m) => m[1]))]; });
}

/** How far the points of a letter lie from its middle, sideways and upwards. Little ticks at the ends hardly count, as they would in its width and height. */
export const extentOf = (at: Cloud): [number, number] => {
  const [x, y] = [0, 1].map((d) => at.filter((_, i) => i % 2 === d)).map((v) => { const m = mean([...v]); return Math.sqrt(mean([...v].map((a) => (a - m) ** 2))); });
  return [x, y];
};
/** Letters that do not quite lie on each other have an average smaller than any of them. This gives it the size they usually have. */
function grown(at: Cloud, members: Cloud[]): Cloud {
  const real = members.map(extentOf);
  // Adding 30 to both leaves an l or an I, which hardly has a width, about as it is.
  const [wide, high] = extentOf(at).map((own, d) => Math.hypot(median(real.map((r) => r[d])), 30) / Math.hypot(own, 30));
  return stretched(at, { wide, lean: 0, rise: 0, high });
}

/** How people differ in one part of the stretch, from everybody's deviations `off(character, person, writing)`. */
function spreadOf(chars: string[], people: number[], off: (ch: string, who: number, take: number) => number) {
  const zones = [...ZONES, ""].map((_, z) => chars.filter((c) => zoneOf(c) === z)), both = (c: string, i: number) => (off(c, i, 0) + off(c, i, 1)) / 2;
  const level = people.map((i) => zones.map((z) => mean(z.map((c) => both(c, i))))), rest = (c: string, k: number) => both(c, people[k]) - level[k][zoneOf(c)];
  const repeat = mean(chars.flatMap((c) => people.map((i) => (off(c, i, 0) - off(c, i, 1)) ** 2 / 2))), letter = Math.max(0, mean(chars.flatMap((c) => people.map((_, k) => rest(c, k) ** 2))) - repeat / 2);
  const twin = mean([...TWINS].flatMap((c) => people.map((_, k) => rest(c, k) * rest(c.toUpperCase(), k))));
  // Levels are averages of some letters, so they also differ by chance; that part is taken off.
  return [...zones.flatMap((a, x) => zones.map((_, y) => mean(level.map((l) => l[x] * l[y])) - (x === y ? (letter + repeat / 2) / a.length : 0))), letter, twin, repeat];
}

/** Boils the sorted letters down to the file the app loads. `without` leaves one person out, so that they can be a fair test. */
export function pack({ ids, variants, stretch, extent, usual: measured }: Atlas, close: Map<string, number>, without = -1): ArrayBuffer {
  const chars = [...variants.keys()], people = ids.map((_, i) => i).filter((i) => i !== without), out: number[] = [];
  const word = (v: number) => out.push(...new Uint8Array(Int16Array.of(Math.round(v)).buffer)), float = (v: number) => out.push(...new Uint8Array(Float32Array.of(v).buffer));
  const usual = new Map(chars.map((ch) => [ch, Object.fromEntries(PARTS.map((part) => [part, median(people.flatMap((i) => stretch.get(ch)![i].map((s) => s[part])))])) as Stretch]));
  for (const part of PARTS) spreadOf(chars, people, (ch, i, take) => clamp(stretch.get(ch)![i][take][part] - usual.get(ch)![part], -0.6, 0.6)).forEach(float);
  float(measured.wide);
  float(measured.high);

  const averages = new Map(chars.map((ch) => [ch, variants.get(ch)!.map(({ habit, stroke, mean: all, members }) => {
    const by = members.filter((m) => m.person !== without);
    return { habit, stroke, by, at: grown(stretched(all.map((_, k) => mean(by.map((m) => m.at[k]))), usual.get(ch)!), by.map((m) => m.at)) };
  })]));
  // Points matched between letters stop a little short of the ends of the strokes. One factor for all letters makes up for that:
  // letter by letter it could not be told, as a loop that is closed twice weighs more than the same loop closed once.
  const [wide, high] = [0, 1].map((d) => median(chars.flatMap((ch) => averages.get(ch)!.flatMap(({ by, at }) => { const own = extentOf(at)[d]; return by.map((m) => extent.get(ch)![m.person][m.take][d] / own); }))));

  for (const ch of chars) {
    const ways = averages.get(ch)!.map(({ habit, stroke, by, at: small }) => {
      const at = stretched(small, { wide, lean: 0, rise: 0, high }), b = boxOf(at), tall = b.y1 - b.y0, [size, middle] = RUNNING[ch] ?? [1, 0];
      // Whatever ends near the line stands on it.
      const y = RUNNING[ch] ? middle : Math.abs(b.y0) < 100 ? tall / 2 : (b.y0 + b.y1) / 2;
      const strokes = strokesOf(stretched(at, { wide: size, lean: 0, rise: 0, high: size }, (-size * (b.x0 + b.x1)) / 2, y - (size * (b.y0 + b.y1)) / 2), stroke).map(tidy);
      return { strokes, long: strokes.flat().length, count: by.length, habit };
    });
    // Without a bar or a loop first, then the plainest or the commonest way. An I without serifs looks like an l, so the one with serifs goes first.
    ways.sort((a, b) => Number(a.habit) - Number(b.habit) || (PLAIN.includes(ch) ? a.long - b.long : ch === "I" ? b.strokes.length - a.strokes.length || b.count - a.count : b.count - a.count));
    const total = ways.reduce((sum, w) => sum + w.count, 0);
    word(ch.codePointAt(0)!);
    out.push(Math.round(255 * clamp(close.get(ch) ?? 0, 0, 0.95)), ways.length);
    for (const w of ways) {
      out.push(Math.round((255 * w.count) / total), w.habit ? 1 : 0, w.strokes.length, ...w.strokes.map((s) => s.length));
      w.strokes.flat(2).forEach(word);
    }
  }
  return new Uint8Array(out).buffer;
}
