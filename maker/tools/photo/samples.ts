// Training pictures for the letter reader. Lines of random writing go through the same cutting code the app uses, and
// every run of up to six pieces becomes a sample: the letter it is, and how nearly it is that one whole letter and nothing else.
// node tools/run.mjs tools/photo/samples.ts OUT.bin --lines 400 --seed 1 [--set trn|tst] [--ways WAYS.json] [--words HAND.jsonl,... --share 0.4] [--real LETTERS] [--masks MASKS.bin] [--no-letters 1]
// --real: letters cut out of scanned pages (sources/letters.py), LETTERS.jsonl and LETTERS.bin; then every line is by one of those people.
// --ways: rarer ways to write a letter, for each person. --words: whole words with their real joins. --masks: examples for the network that says which ink is whose (cut.py).
import { closeSync, openSync, readFileSync } from "node:fs";
import { CLASSES } from "@/lib/photo/classes";
import { COPY_LINES } from "@/lib/lines";
import { cutPieces } from "@/lib/photo/pieces";
import { blur, map8, mapF, type MapF } from "@/lib/photo/raster";
import { penOf } from "@/lib/photo/frame";
import { bridge } from "@/lib/photo/ink";
import { median, resample } from "@/lib/pen/geom";
import { SMALL } from "@/lib/scale";
import type { Vec } from "@/lib/types";
import { readUji } from "../uji";
import { maskWriter } from "./masks";
import { emit } from "./record";

const arg = (name: string, or: string) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : or);
const file = process.argv[2], LINES = Number(arg("lines", "50")), SET = arg("set", "trn");
let state = Number(arg("seed", "1")) * 2654435761;
const rnd = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const U = (a: number, b: number) => a + (b - a) * rnd(), N = (m: number, s: number) => m + s * Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];

type Hand = Map<string, Vec[][][]>;
const hands: Hand[] = [], names: string[] = [];
{
  const all = readUji().filter((s) => s.set === SET);
  for (const writer of new Set(all.map((s) => s.writer))) {
    const mine = all.filter((s) => s.writer === writer), ys = (s: (typeof mine)[0]) => s.strokes.flat().map((p) => p[1]), small = mine.filter((s) => SMALL.includes(s.ch));
    const base = median(small.map((s) => Math.min(...ys(s)))), xh = median(small.map((s) => Math.max(...ys(s)))) - base, hand: Hand = new Map();
    for (const s of mine) hand.set(s.ch, [...(hand.get(s.ch) ?? []), s.strokes.map((t) => resample(smooth(t.map(([x, y]): Vec => [x / xh, (y - base) / xh])), 0.05))]);
    hands.push(hand);
    names.push(writer);
  }
}
function smooth(t: Vec[]): Vec[] {
  if (t.length < 5) return t;
  return t.map((p, i) => {
    if (!i || i === t.length - 1) return p;
    const a = t[Math.max(0, i - 2)], b = t[i - 1], c = t[i + 1], d = t[Math.min(t.length - 1, i + 2)];
    return [(a[0] + 2 * b[0] + 3 * p[0] + 2 * c[0] + d[0]) / 9, (a[1] + 2 * b[1] + 3 * p[1] + 2 * c[1] + d[1]) / 9];
  });
}

/** The rarer ways: for each person and character a few, each with its name. */
type Way = { ch: string; way: string; person: string; set: string; source: string; strokes: Vec[][] };
const ways = new Map<string, Map<string, Vec[][][]>[]>();
if (arg("ways", "")) for (const w of JSON.parse(readFileSync(arg("ways", ""), "utf8")) as Way[]) if (w.set === SET && w.source !== "own") {
  const k = `${w.person} ${w.ch}`, all = ways.get(k) ?? [], fine = w.strokes.map((t) => resample(t, 0.05));
  all.push(new Map([[w.ch, [fine]]]));
  ways.set(k, all);
}
/** A person who writes some letters another way, and always so. */
function another(i: number): Hand {
  const own = hands[i], out: Hand = new Map(own);
  for (const ch of "agq147") {
    const all = ways.get(`${names[i]} ${ch}`);
    if (all && rnd() < 0.45) out.set(ch, pick(all).get(ch)!);
  }
  return out;
}

/** Letters as they were really written on paper: a picture each, how high a small x of this person is in it, and where the line runs. */
type Real = { ch: string; w: number; h: number; pen: number; xh: number; base: number; at: number };
type Paper = { letters: Map<string, Real[]>; pen: number };
const papers: Paper[] = [], ink = arg("real", "") ? readFileSync(`${arg("real", "")}.bin`) : Buffer.alloc(0);
if (arg("real", "")) {
  const all = new Map<string, Real[]>();
  for (const l of readFileSync(`${arg("real", "")}.jsonl`, "utf8").trim().split("\n")) {
    const j = JSON.parse(l) as Real & { writer: string; set: string };
    if (j.set === SET && CLASSES.includes(j.ch)) all.set(j.writer, [...(all.get(j.writer) ?? []), j]);
  }
  for (const mine of all.values()) {
    const letters = new Map<string, Real[]>();
    for (const l of mine) letters.set(l.ch, [...(letters.get(l.ch) ?? []), l]);
    if (letters.size > 40) papers.push({ letters, pen: median(mine.map((l) => l.pen / l.xh)) });
  }
  if (!papers.length) throw new Error(`no ${SET} people in ${arg("real", "")}`);
}

/** People who wrote whole words, with their joins. Units as above: a small x is 1 high and stands on 0, y up. */
type Word = { text: string; letters: { ch: string; strokes: Vec[][] }[] };
const writers: Word[][] = arg("words", "").split(",").filter(Boolean).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { set: string; words: Word[] }).filter((w) => w.set === SET && w.words.length > 8).map((w) => w.words)), SHARE = writers.length ? Number(arg("share", "0.4")) : 0;
/** One line of real words by one person, a little changed as a whole. */
function wordLine(xh: number, words: Word[]): Placed[] {
  const lean = Math.max(-0.4, Math.min(0.4, N(0, 0.12))), space = U(0.5, 1.1), out: Placed[] = [], goal = 20 + Math.floor(rnd() * 14);
  for (let x = 0; out.length < goal; ) {
    const word = pick(words), sx = Math.exp(N(0, 0.08)), sy = Math.exp(N(0, 0.06)), a = N(0, 0.025), dy = N(0, 0.05), wob = [N(0, 0.03), N(0, 0.03), U(0, 6), U(0.8, 2.5)], all = word.letters.flatMap((l) => l.strokes.flat()), low = Math.min(...all.map((p) => p[0])), wide = Math.max(...all.map((p) => p[0])) - low;
    for (const { ch, strokes } of word.letters) out.push({ ch, first: ch === word.letters[0].ch && strokes === word.letters[0].strokes, strokes: strokes.map((t) => resample(t, 0.05).map(([u, v]): Vec => {
      const p = (u - low + wob[0] * Math.sin(v * wob[3] + wob[2])) * sx, q = (v + wob[1] * Math.sin(u * wob[3] + wob[2])) * sy;
      return [(x + p + q * lean) * xh, -(q + a * p + dy) * xh];
    })) });
    x += wide * sx + space * Math.exp(N(0, 0.2));
  }
  return out;
}

/** Signs the dataset lacks, the way people draw them. x-height is 1, capitals reach about 1.6. */
function sign(ch: string): Vec[][] {
  const h = U(1.35, 1.9), arc = (cx: number, cy: number, rx: number, ry: number, a: number, b: number, n = 16): Vec[] => Array.from({ length: n }, (_, i) => {
    const t = ((a + ((b - a) * i) / (n - 1)) * Math.PI) / 180;
    return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)];
  });
  const w = U(0.75, 1.15);
  const all: Record<string, () => number[][][]> = {
    "&": () => pick([
      () => [[[0.95, 0.1], [0.25, 0.72 * h], ...arc(0.45, 0.82 * h, 0.2, 0.16 * h, 190, -20, 12), [0.42, 0.5 * h], ...arc(0.36, 0.22 * h, 0.32, 0.22 * h, 95, 330), [0.95, 0.55 * h]] as Vec[]],
      () => [[...arc(0.5, 0.74 * h, 0.3, 0.22 * h, 20, 250, 14), ...arc(0.45, 0.27 * h, 0.42, 0.25 * h, 100, 340, 18)], [[0.5, h * 1.02], [0.5, -0.06 * h]]],
      () => [[...arc(0.5, 0.74 * h, 0.3, 0.22 * h, 20, 250, 14), ...arc(0.45, 0.27 * h, 0.42, 0.25 * h, 100, 350, 18)], [[0.45, 0.27 * h], [1, 0.27 * h]]],
      () => [[[0.75, 0.62 * h], ...arc(0.4, 0.75 * h, 0.27, 0.2 * h, 60, 270, 12), ...arc(0.4, 0.27 * h, 0.4, 0.28 * h, 90, 300, 14), [0.98, 0.62 * h]]],
    ])(),
    "#": () => [[[0.3, 0], [0.45, h * 0.95]], [[0.65, 0], [0.8, h * 0.95]], [[0.08, 0.33 * h], [0.98, 0.36 * h]], [[0.12, 0.63 * h], [1.02, 0.66 * h]]],
    "+": () => [[[0.4, 0.1], [0.4, 0.9]], [[0, 0.5], [0.8, 0.5]]],
    "=": () => [[[0, 0.68], [0.75, 0.68]], [[0, U(0.3, 0.42)], [0.75, 0.36]]],
    "/": () => [[[0, -0.1], [U(0.35, 0.8), h]]],
    "\\": () => [[[0, h], [U(0.35, 0.8), -0.1]]],
    "|": () => [[[0, -0.2], [0, h * 1.05]]],
    "*": () => (rnd() < 0.5 ? [[[0.3, 0.55 * h], [0.3, h]], [[0.08, 0.66 * h], [0.52, 0.9 * h]], [[0.08, 0.9 * h], [0.52, 0.66 * h]]] : [[[0.05, 0.6 * h], [0.55, h]], [[0.05, h], [0.55, 0.6 * h]], [[0, 0.8 * h], [0.6, 0.8 * h]]]),
    _: () => [[[0, U(-0.2, 0.02)], [U(0.7, 1.3), -0.08]]],
    "[": () => [[[0.4, h], [0.05, h], [0.05, -0.05], [0.4, -0.05]]],
    "]": () => [[[0, h], [0.35, h], [0.35, -0.05], [0, -0.05]]],
    "{": () => [[...arc(0.45, h - 0.2, 0.18, 0.2, 90, 180, 8), [0.27, 0.62 * h], [0.05, 0.5 * h], [0.27, 0.38 * h], ...arc(0.45, 0.15, 0.18, 0.2, 180, 270, 8)]],
    "}": () => [[...arc(0, h - 0.2, 0.18, 0.2, 90, 0, 8), [0.18, 0.62 * h], [0.4, 0.5 * h], [0.18, 0.38 * h], ...arc(0, 0.15, 0.18, 0.2, 0, -90, 8)]],
    "^": () => [[[0, 0.6 * h], [0.3, h], [0.6, 0.6 * h]]],
    "~": () => [[...arc(0.2, 0.5, 0.2, 0.16, 180, 0, 9), ...arc(0.6, 0.5, 0.2, 0.16, 180, 360, 9)]],
    "`": () => [[[0, h], [U(0.12, 0.3), h - U(0.2, 0.35)]]],
    "£": () => [[...arc(0.55, h * 0.78, 0.25, 0.2 * h, 20, 180, 12), [0.32, 0.45 * h], [0.25, 0.12], [0.02, 0], [0.4, 0.06], [0.85, 0]], [[0.08, 0.45 * h], [0.62, 0.47 * h]]],
  };
  return all[ch]().map((s) => {
    const fine = resample(s.map(([x, y]): Vec => [x * w, y]), 0.05), a = N(0, 0.05), b = N(0, 0.05), f = U(0.6, 1.8), dx = N(0, 0.03), dy = N(0, 0.03);
    return fine.map(([x, y], i): Vec => [x + dx + a * Math.sin((i / fine.length) * 3.14 * f), y + dy + b * Math.sin((i / fine.length) * 3.14 * f)]);
  });
}

/** Everyday words, so that letters meet the neighbours they have in real writing. */
const EVERYDAY = "the of and to in is you that it he was for on are as with his they at be this have from or one had by word but not what all were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why ask went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world high every near add food between own below country plant last school father keep tree never start city earth eye light thought head under story saw left few while along might close something seem next hard open example begin life always those both paper together got group often run Dear Love Happy Mum Dad London Friday June Queen York Jack Kate Zoe Oxford Victor India".split(" ");
const someWords = () => Array.from({ length: 6 }, () => pick(EVERYDAY)).join(" ");

type Placed = { ch: string; strokes: Vec[][]; /** Starts a word. */ first: boolean; /** A picture instead of strokes: x = a u + b v + c, y = d u + e v + f from its points to the page. */ real?: { of: Real; to: number[] } };
/** Points that say where a letter reaches. */
const reach = (l: Placed): Vec[] => (l.real ? [[0, 0], [l.real.of.w, 0], [0, l.real.of.h], [l.real.of.w, l.real.of.h]].map(([u, v]): Vec => [l.real!.to[0] * u + l.real!.to[1] * v + l.real!.to[2], l.real!.to[3] * u + l.real!.to[4] * v + l.real!.to[5]]) : l.strokes.flat());
const shifted = (l: Placed, x: number, y: number): Placed => ({ ...l, strokes: l.strokes.map((t) => t.map(([u, v]): Vec => [u + x, v + y])), ...(l.real ? { real: { of: l.real.of, to: l.real.to.map((n, i) => (i === 2 ? n + x : i === 5 ? n + y : n)) } } : {}) });
/** One line of made-up writing in pixels, baseline at y = 0, y down. */
function writeLine(xh: number, one: Hand | null, real: string | null, paper: Paper | null = null): Placed[] {
  const lean = Math.max(-0.45, Math.min(0.6, N(0.02, 0.17))), gap = rnd() < 0.6 ? U(0.1, 0.42) : U(-0.03, 0.12), loose = rnd() < 0.25, joined = rnd() < 0.3, out: Placed[] = [];
  joinedRow = joined;
  let x = 0;
  const words = real?.split(" "), count = words ? words.join("").length : 26 + Math.floor(rnd() * 12);
  let word = 0, spot = 0;
  while (out.length < count) {
    const first = word <= 0;
    if (first) {
      word = words ? words[spot++].length : loose ? 1 : 1 + Math.floor(rnd() * 8);
      x += Math.max(0.35, N(0.85, 0.2)) * xh;
    }
    const kind = rnd(), ch = words ? words.join("")[out.length] : kind < 0.42 ? CLASSES[Math.floor(rnd() * 26)] : kind < 0.62 ? CLASSES[26 + Math.floor(rnd() * 26)] : kind < 0.72 ? CLASSES[52 + Math.floor(rnd() * 10)] : CLASSES[62 + Math.floor(rnd() * (CLASSES.length - 62))];
    const who = Math.floor(rnd() * hands.length), rare = one || rnd() > 0.25 ? undefined : ways.get(`${names[who]} ${ch}`), takes = rare ? pick(rare).get(ch) : (one ?? hands[who]).get(ch), base = takes ? pick(takes) : sign(ch);
    const a = N(0, 0.06), sx = Math.exp(N(0, 0.1)), sy = Math.exp(N(0, 0.07)), sh = lean + N(0, 0.06), wob = [N(0, 0.035), N(0, 0.035), U(0, 6), U(1.5, 4)], c = Math.cos(a), s = Math.sin(a);
    const scan = paper?.letters.get(ch);
    if (scan) {
      // From the picture's points to units of a small x, y up, then the same changes as for strokes.
      const of = pick(scan), k = 1 / of.xh, l: Placed = { ch, strokes: [], first, real: { of, to: [k * c * sx * xh, -k * (-s * sx + sh * 1) * xh, 0, -k * s * sy * xh, k * c * sy * xh, 0] } };
      l.real!.to[2] = -l.real!.to[1] * of.base;
      l.real!.to[5] = -l.real!.to[4] * of.base;
      const at = reach(l).map((p) => p[0]), low = Math.min(...at), high = Math.max(...at);
      out.push(shifted(l, x - low, N(0, 0.05) * xh));
      x += high - low + Math.max(-0.12, N(gap, 0.08)) * xh;
      word--;
      continue;
    }
    let strokes = base.map((t) => t.map(([u, v]): Vec => {
      const p = u + wob[0] * Math.sin(v * wob[3] + wob[2]), q = v + wob[1] * Math.sin(u * wob[3] + wob[2]), X = (p * c - q * s) * sx + q * sh, Y = (p * s + q * c) * sy;
      return [X * xh, -Y * xh];
    }));
    const low = Math.min(...strokes.flat().map((p) => p[0])), high = Math.max(...strokes.flat().map((p) => p[0])), dy = N(0, 0.05) * xh, shift = x - low;
    strokes = strokes.map((t) => t.map(([u, v]): Vec => [u + shift, v + dy]));
    const before = out[out.length - 1];
    if (joined && word > 0 && before && !before.real && /\p{Ll}/u.test(ch) && /\p{Ll}/u.test(before.ch) && !loose) {
      // Joined-up: carry the pen from the end of the last letter to the start of this one.
      const e = before.strokes.reduce((m, t) => (t.length > 3 && t[t.length - 1][0] > m[0] ? t[t.length - 1] : m), [-1e9, 0] as Vec), b = strokes.reduce((m, t) => (t.length > 3 && t[0][0] < m[0] ? t[0] : m), [1e9, 0] as Vec);
      if (b[0] > e[0] && b[0] - e[0] < 1.3 * xh && Math.abs(b[1] - e[1]) < 1.1 * xh) {
        const sag = U(0, 0.12) * xh, link = Array.from({ length: 14 }, (_, i): Vec => {
          const t = i / 13;
          return [e[0] + (b[0] - e[0]) * t, e[1] + (b[1] - e[1]) * (t * t * (3 - 2 * t)) + sag * Math.sin(Math.PI * t)];
        });
        before.strokes.push(link.slice(0, 8));
        strokes.push(link.slice(7));
      }
    }
    out.push({ ch, strokes, first });
    x += high - low + Math.max(-0.12, N(gap, 0.08)) * xh;
    word--;
  }
  return out;
}

const why: Record<string, number[]> = {}, lostChars: string[] = [];
let joinedRow = false;
const fd = openSync(file, "w"), tally = { letters: 0, not: 0, lost: 0, lines: 0, masks: 0 }, masks = arg("masks", "") ? maskWriter(arg("masks", ""), rnd) : null;
for (let n = 0; n < LINES; n += 2) {
  // Two lines at a time, one above the other, so that tails and tall letters of a neighbouring line get in the way as they do on paper.
  const xh = U(23, 45), drawn = Math.min(0.42 * xh, Math.exp(U(Math.log(2.2), Math.log(15)))), size = xh * U(1.0, 1.65), who = Math.floor(rnd() * hands.length), one = rnd() < 0.75 ? (ways.size ? another(who) : hands[who]) : null, apart = U(1.9, 3.6) * xh, writer = rnd() < SHARE ? pick(writers) : null, paper = papers.length ? pick(papers) : null;
  const rows = [0, 1].map((k) => (writer ? wordLine(xh, writer) : writeLine(xh, one, [() => pick(COPY_LINES), someWords, () => null][rnd() < 0.3 ? 0 : rnd() < 0.4 ? 1 : 2](), paper)).map((l) => ({ ...shifted(l, 0, k * apart), line: k }))), nib = paper ? Math.max(1.5, paper.pen * xh) : drawn;
  if (rnd() < 0.5) rows[1] = rows[1].map((l) => ({ ...shifted(l, 1.5 * xh, 0), line: 1 }));
  const text = rows.flat(), pts = text.flatMap(reach), pad = 10 + nib, x0 = Math.min(...pts.map((p) => p[0])) - pad, y0 = Math.min(...pts.map((p) => p[1])) - pad;
  const w = Math.ceil(Math.max(...pts.map((p) => p[0])) + pad - x0), h = Math.ceil(Math.max(...pts.map((p) => p[1])) + pad - y0), cover = mapF(w, h), owner = new Int16Array(w * h).fill(-1), under: Map<number, number>[] = text.map(() => new Map());
  const press = Array.from({ length: 64 }, () => Math.max(0.7, N(1, 0.09)));
  text.forEach((l, k) => l.strokes.forEach((t, j) => {
    const path = t.length > 1 ? resample(t, 1) : t, tap = path.length < nib * 0.35;
    path.forEach(([px, py], i) => {
      const f = (i / 40 + k * 7 + j * 3) % 63, r = ((nib / 2) * (press[Math.floor(f)] * (1 - (f % 1)) + press[Math.floor(f) + 1] * (f % 1))) * (tap ? 1.2 : 1), cx = px - x0, cy = py - y0;
      for (let v = Math.max(0, Math.floor(cy - r - 1)); v <= Math.min(h - 1, cy + r + 1); v++) for (let u = Math.max(0, Math.floor(cx - r - 1)); u <= Math.min(w - 1, cx + r + 1); u++) {
        const c = Math.min(1, r + 0.5 - Math.hypot(u - cx, v - cy)), at = v * w + u;
        if (masks && c > 0.35) under[k].set(at, 1);
        if (c > cover.d[at]) {
          cover.d[at] = c;
          owner[at] = k;
        }
      }
    });
  }));
  text.forEach((l, k) => {
    if (!l.real) return;
    const { of, to: [a, b, c, d, e, f] } = l.real, det = a * e - b * d, at = reach(l), low = [0, 1].map((i) => Math.min(...at.map((p) => p[i])) - (i ? y0 : x0)), high = [0, 1].map((i) => Math.max(...at.map((p) => p[i])) - (i ? y0 : x0));
    for (let v = Math.max(0, Math.floor(low[1])); v <= Math.min(h - 1, high[1] + 1); v++) for (let u = Math.max(0, Math.floor(low[0])); u <= Math.min(w - 1, high[0] + 1); u++) {
      const px = u + x0 - c, py = v + y0 - f, i = (e * px - b * py) / det, j = (a * py - d * px) / det, i0 = Math.floor(i), j0 = Math.floor(j);
      if (i0 < 0 || j0 < 0 || i0 >= of.w - 1 || j0 >= of.h - 1) continue;
      const q = of.at + j0 * of.w + i0, s = i - i0, t = j - j0, r = ((ink[q] * (1 - s) + ink[q + 1] * s) * (1 - t) + (ink[q + of.w] * (1 - s) + ink[q + of.w + 1] * s) * t) / 255, to = v * w + u;
      if (masks && r > 0.35) under[k].set(to, 1);
      if (r > cover.d[to]) (cover.d[to] = r), (owner[to] = k);
    }
  });
  // The photo: soft edges, grain in the ink, a threshold that is never quite in the middle.
  const soft: MapF = blur(cover, U(0.4, 1.5)), grain = blur({ w, h, d: Float32Array.from({ length: w * h }, () => rnd() - 0.5) }, U(0.8, 2.6)), rough = rnd() < 0.35 ? U(0.5, 2.2) : U(0, 0.5), cut = U(0.34, 0.62), on = map8(w, h);
  // Printed lines are taken out before this, which leaves thin places in strokes that cross them and bits of line beside them.
  if (rnd() < 0.35) for (let y = U(0, 0.5) * xh, step = U(0.55, 2.4) * xh, tilt = N(0, 0.01), thick = U(1, 3.2), fade = U(0.45, 1), rest = rnd() < 0.5 ? U(0, 0.12) : 0; y < h; y += step) for (let x = 0, on2 = 0; x < w; x++) {
    if (on2 > 0) on2--;
    else if (rnd() < rest / 12) on2 = Math.round(U(3, 26));
    for (let v = Math.max(0, Math.round(y + tilt * x)); v < Math.min(h, y + tilt * x + thick); v++) {
      const at = v * w + x;
      if (soft.d[at] > 0.25) soft.d[at] *= rnd() < 0.8 ? fade : 1;
      else if (on2) soft.d[at] = Math.max(soft.d[at], U(0.5, 0.9));
    }
  }
  let spread = 0;
  for (let i = 0; i < grain.d.length; i += 7) spread += grain.d[i] ** 2;
  spread = Math.sqrt(spread / Math.ceil(grain.d.length / 7)) || 1;
  for (let i = 0; i < on.d.length; i++) on.d[i] = (soft.d[i] *= 1 + (0.16 * rough * grain.d[i]) / spread) > cut ? 1 : 0;
  // The app does not know exactly where the lines are, so neither does this.
  const off = [N(0, 0.2) * xh, N(0, 0.2) * xh], pen = penOf(on);
  bridge(on, soft, () => cut, pen);
  const pieces = cutPieces(on, null, size, pen, [0, 1].map((k) => () => k * apart - y0 - xh / 2 + off[k]));
  // Which letter each piece belongs to.
  const total = new Float64Array(text.length), share = pieces.list.map(() => new Map<number, number>());
  for (let i = 0; i < owner.length; i++) if (pieces.map[i]) {
    let o = owner[i];
    if (o < 0) for (const j of [i - 1, i + 1, i - w, i + w]) if (owner[j] >= 0) o = owner[j];
    if (o < 0) continue;
    total[o]++;
    const m = share[pieces.map[i] - 1];
    m.set(o, (m.get(o) ?? 0) + 1);
  }
  const found = arg("no-letters", "") ? new Set<number>() : emit(pieces, { share, total, cls: (o) => CLASSES.indexOf(text[o].ch) }, pen, size, 3.2 * xh, rnd, fd, tally);
  if (masks) tally.masks += masks.page(pieces, { owner, under, share, total }, text.map((l, k) => ({ cls: CLASSES.indexOf(l.ch), before: k && !l.first && text[k - 1].line === l.line ? CLASSES.indexOf(text[k - 1].ch) : -1, after: k + 1 < text.length && !text[k + 1].first && text[k + 1].line === l.line ? CLASSES.indexOf(text[k + 1].ch) : -1 })), pen, size, xh);
  if (process.env.WHY) text.forEach((l, k) => {
    const key = `${nib / xh < 0.12 ? "thin" : nib / xh < 0.25 ? "medium" : "thick"} ${joinedRow ? "joined" : "apart"}`, t = (why[key] ??= [0, 0, 0, 0]);
    t[0]++;
    if (found.has(k)) return;
    t[1]++;
    // Is it mixed with a neighbour inside one piece, or spread over pieces that are not in a row?
    const mixed = share.some((m) => m.has(k) && m.size > 1 && m.get(k)! / total[k] > 0.08 && [...m].some(([o, c]) => o !== k && c / total[k] > 0.08));
    t[mixed ? 2 : 3]++;
    if (!mixed) lostChars.push(l.ch);
  });
  if (process.env.WHY && n < 8) {
    // Colours are pieces; letters that no run of pieces gives whole are marked below.
    const o = Buffer.alloc(w * h * 3, 255), col = [[220, 40, 40], [40, 120, 220], [20, 150, 60], [190, 110, 0], [140, 40, 190], [0, 150, 150]];
    for (let i = 0; i < pieces.map.length; i++) if (pieces.map[i]) o.set(col[pieces.map[i] % 6], i * 3);
    text.forEach((l, k) => {
      if (found.has(k)) return;
      const q = reach(l), a = Math.round(Math.min(...q.map((v) => v[0])) - x0), b = Math.round(Math.max(...q.map((v) => v[0])) - x0), y = Math.min(h - 3, Math.round(Math.max(...q.map((v) => v[1])) - y0 + nib));
      for (let u = a; u <= b; u++) for (let v = 0; v < 3; v++) o.set([255, 0, 255], ((y + v) * w + u) * 3);
    });
    (await import("sharp")).default(o, { raw: { width: w, height: h, channels: 3 } }).png().toFile(`${file}-${n}.png`);
  }
  tally.lost += text.length - found.size;
  tally.lines += 2;
  // Pages are large and short-lived; without this the process holds on to hundreds of megabytes (needs --expose-gc). Not after every page, because with many words in memory it takes longer than the page.
  if (n % 48 === 46) (globalThis as { gc?: () => void }).gc?.();
}
closeSync(fd);
masks?.close();
console.log(file, JSON.stringify(tally), "cpu s", (process.cpuUsage().user / 1e6).toFixed(1));
if (process.env.WHY) console.log("kind: letters, lost, mixed with a neighbour in one piece, spread over pieces", why, lostChars.join(""));
