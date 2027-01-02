import { even } from "../pen";
import type { Box, Ink, Vec } from "../types";
import { closest, sidesOf, widen } from "./gap";
import type { Kit } from "./kit";
import { markOf } from "./marks";
import { topped } from "./measure";
import type { Lines } from "./neat";
import { beside, boxOf, merged, place, put, resized, type Shape } from "./shape";

/** Every accented letter of the European languages written in Latin script, of Turkish, Vietnamese and pinyin. */
export const ACCENTED =
  "ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿĀāĂăĄąĆćĈĉĊċČčĎďĒēĔĕĖėĘęĚěĜĝĞğĠġĢģĤĥĨĩĪīĬĭĮįİĴĵĶķĹĺĻļĽľŃńŅņŇňŌōŎŏŐőŔŕŖŗŘřŚśŜŝŞşŠšŢţŤťŨũŪūŬŭŮůŰűŲųŴŵŶŷŸŹźŻżŽž" +
  "ǍǎǏǐǑǒǓǔǕǖǗǘǙǚǛǜǦǧǨǩǪǫȘșȚțḂḃḊḋḞḟṀṁṖṗṠṡṪṫẀẁẂẃẄẅỲỳṢṣẸẹỌọ" +
  "ƠơƯưẠạẢảẤấẦầẨẩẪẫẬậẮắẰằẲẳẴẵẶặẺẻẼẽẾếỀềỂểỄễỆệỈỉỊịỎỏỐốỒồỔổỖỗỘộỚớỜờỞởỠỡỢợỤụỦủỨứỪừỬửỮữỰựỴỵỶỷỸỹ";

/** Small letters without a stem that reaches up. */
const LOW = /[acegijmnopqrsuvwxyzıȷæœø]/;

/** Where the near edge of a mark belongs above and below a letter: over the middle of the top (or bottom) of its ink, not of its box. */
export function seats(s: Shape, lines: Lines, pen: number, ch: string): { top: Vec; bottom: Vec } {
  // An a that came out tall is still an a: its accent belongs right above it.
  const { y, h } = boxOf(s), high = y + h > lines.x * 1.3 && !LOW.test(ch.normalize("NFD")[0]), reach = Math.min(h * 0.35, lines.x * 0.4);
  return {
    top: [middle(s, (py) => py > y + h - reach), Math.max(y + h, high ? lines.cap * 0.94 : lines.x * 0.96) + lines.float * (high ? 0.6 : 1)],
    bottom: [middle(s, (py) => py < y + reach), Math.min(y, 0) - pen * 0.5 - lines.x * 0.055],
  };
}
function middle(s: Shape, inside: (y: number) => boolean): number {
  let lo = Infinity, hi = -Infinity;
  for (const r of s.ink) for (const [x, y] of r) if (inside(y)) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
  return (lo + hi) / 2;
}

/**
 * A free place for a mark beside the stem of a tall letter or beside a tail: beyond its end the mark would need very tall
 * lines of text. `level` is as near as it may come to the middle of the line, `white` the least distance to other ink.
 */
function nook(s: Shape, mark: Box, level: number, side: "top" | "bottom", white: number): Vec {
  const { x, w } = boxOf(s), ink = even(s.ink, 12).flat(), half = mark.w / 2, centre = x + w / 2;
  let best: Vec = [centre, level], least = Infinity;
  for (let at = x + half; at <= x + w + half + white; at += 12) {
    const near = ink.filter((p) => Math.abs(p[0] - at) < half + white).map((p) => p[1]);
    const y = side === "top" ? Math.max(level, ...near.map((v) => v + white)) : Math.min(level, ...near.map((v) => v - white)), cost = Math.abs(y - level) + Math.abs(at - centre) * 0.3;
    if (cost < least) { least = cost; best = [at, y]; }
  }
  return best;
}

/** For a second mark, going one unit aside is as bad as going this many units up. */
const ASIDE = 0.5;
/**
 * How far a second mark goes up and to the right of the first, the way Vietnamese is written: as low and as near to the
 * middle as it can stand with `white` all around it. Both marks have their middle at x = 0 and their near edge at y = 0.
 */
function second(first: Shape, mark: Shape, white: number): Vec {
  // Seen from the side, up is right: then this is the same question as how near two letters can stand.
  const tipped = (ink: Ink): Ink => ink.map((r) => r.map(([x, y]): Vec => [y, x])), a = boxOf(first), b = boxOf(mark), below = widen(sidesOf(tipped(first.ink), 0, 0, a.h).right, white);
  let best: Vec = [0, 0], least = Infinity;
  for (let dx = 0; dx < (a.w + b.w) / 2 + white + 10; dx += 10) {
    const y = Math.max(a.h * 0.5, a.h + closest(below, sidesOf(tipped(put(mark, { dx }).ink), 0, 0, b.h).left, white)), cost = y + dx * ASIDE;
    if (cost < least) { least = cost; best = [dx, y]; }
  }
  return best;
}

/** The point where the right side of the top of a letter ends. */
function shoulder(s: Shape): Vec {
  const { y, h } = boxOf(s), high = s.ink.flat().filter((p) => p[1] > y + h * 0.7), x = Math.max(...high.map((p) => p[0]));
  return [x, Math.max(...high.filter((p) => p[0] > x - h * 0.12).map((p) => p[1]))];
}

/**
 * Builds a letter with one or more marks from the letter without them. Nothing if the letter itself is missing. The
 * plain letter starts at x = 0 and marks may stick out to its left. `like` says which character it is spaced like,
 * unless it needs its own spacing.
 */
export function accented(ch: string, kit: Kit): { shape: Shape; like?: string } | null {
  const [letter, ...marks] = ch.normalize("NFD"), { x, cap } = kit.lines, unit = x / 440, large = letter !== letter.toLowerCase();
  const bare = "ij".includes(letter) && topped(`x${marks.join("")}`), found = bare ? kit.body(letter) : kit.own(letter);
  if (!found) return null;
  const base = place(found, { x: 0, atX: 0 }), box = boxOf(base), seat = seats(base, kit.lines, kit.pen, letter);
  let whole = base, first: { mark: Shape; x: number; y: number } | undefined, like: string | undefined = bare ? (letter === "i" ? "ı" : "ȷ") : letter;
  for (const m of marks) {
    // Unicode calls these two accents cedilla and caron, but they are written as a comma below and an apostrophe.
    const code = m === "\u0327" && "gklnrtGKLNRT".includes(letter) ? (letter === "g" ? "\u0312" : "\u0326") : m;
    if (m === "\u030c" && "dtlL".includes(letter)) {
      const tick = kit.own("'") ?? kit.draw("'", [[[6, 700], [0, 560]]]), small = resized(tick, Math.min(1, (150 * unit) / boxOf(tick).h), kit.pen * 0.9);
      const y = box.y + box.h, low = y - boxOf(small).h - kit.pen, near = Math.max(...base.ink.flat().filter((p) => p[1] > low).map((p) => p[0]));
      whole = beside(whole, place(small, { x: near + kit.pen * 0.6 + 14 * unit, atX: 0, y: y + (letter === "t" ? 60 * unit : 0), atY: 1 }));
      like = undefined;
      continue;
    }
    if (m === "\u031b") {
      // The horn of Vietnamese ơ and ư grows out of the right shoulder.
      const [sx, sy] = shoulder(base), h = Math.min(sy, (large ? cap : x) * 0.98);
      whole = merged(whole, kit.trace("horn", [[sx - kit.pen * 0.3, h - kit.pen * 0.6], [sx + 40 * unit, h + 4 * unit], [sx + 62 * unit, h + 52 * unit], [sx + 40 * unit, h + 96 * unit]]));
      continue;
    }
    const mark = markOf(code, kit);
    if (!mark) return null;
    const b = boxOf(mark.shape), white = kit.pen * 0.5 + 24 * unit;
    if (mark.side === "bottom") {
      const [mx, my] = box.y < -0.3 * x ? nook(base, b, -white, "bottom", white) : seat.bottom;
      if (mark.joined) whole = merged(whole, put(mark.shape, { dx: Math.round(m === "\u0328" ? box.w * 0.72 : mx), dy: Math.round(box.y) }));
      else whole = beside(whole, put(mark.shape, { dx: Math.round(mx), dy: Math.round(my) }));
      continue;
    }
    if (first) {
      // A little smaller, to keep lines of text low.
      const mark2 = put(mark.shape, { sx: 0.86 }), [dx, dy] = second(first.mark, mark2, kit.pen * 0.3 + 16 * unit);
      whole = beside(whole, put(mark2, { dx: Math.round(first.x + dx), dy: Math.round(first.y + dy) }));
      continue;
    }
    // On ĺ the accent stays near the top of the stem. On ĥ, ḃ and others it sits on the lower part of the letter.
    const tall = !large && !LOW.test(letter) && box.y + box.h > x * 1.3, [mx, lift] = tall ? nook(base, b, letter === "l" ? box.y + box.h - b.h * 0.8 : x + kit.lines.float, "top", white) : seat.top;
    if (tall && mx + b.w / 2 > box.w) like = undefined;
    first = { mark: mark.shape, x: Math.round(mx + (m === "\u0301" ? 18 : m === "\u0300" ? -18 : 0) * unit), y: Math.round(lift) };
    whole = beside(whole, put(mark.shape, { dx: first.x, dy: first.y }));
  }
  return { shape: whole, like };
}
