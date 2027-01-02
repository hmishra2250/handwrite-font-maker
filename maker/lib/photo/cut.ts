import { boxOf, weigh, type Alignment, type LineSize, type Look, type Match, type Text } from "./align";
import { HEIGHTS } from "./heights";
import { quick, unpack } from "./net";
import type { LineShape, Piece, Pieces } from "./pieces";

/** Side of the picture the cutting network looks at. */
export const SIDE = 48;
type Box = { x0: number; y0: number; x1: number; y1: number };
export type View = {
  /** Left upper corner in the page's pixels, and spots of the view per pixel. */
  x: number;
  y: number;
  k: number;
  /** Height and width of the letter's box, pen, how far its middle is above the middle of the line, and the scale: all in usual heights. */
  measures: [number, number, number, number, number];
  /** Adds one pixel of the page to a map of SIDE × SIDE. */
  add(map: Float32Array, x: number, y: number): void;
};

/**
 * A letter and what is around it, the way the cutting network sees it: 48 × 48 spots over about 2.6 usual heights, less
 * for a large letter. `out` gets two numbers for each spot: ink of the given pieces, and other ink. Without pieces `box` says
 * where to look. Instead of pieces a test can say which pixels are the letter's; `box` then goes around those.
 */
export function viewOf(p: Pieces, ids: readonly number[] | ((at: number) => boolean), pen: number, size: number, line: LineShape | undefined, out: Float32Array, box?: Box): View {
  const own = typeof ids === "function" ? ids : (at: number) => ids.includes(p.map[at]), b = box ?? (ids as readonly number[]).reduce<Box>((q, i) => {
    const { x0, y0, x1, y1 } = p.list[i - 1];
    return { x0: Math.min(q.x0, x0), y0: Math.min(q.y0, y0), x1: Math.max(q.x1, x1), y1: Math.max(q.y1, y1) };
  }, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
  const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1, k = Math.min(18 / size, 34 / Math.max(w, h)), cx = (b.x0 + b.x1 + 1) / 2, cy = (b.y0 + b.y1 + 1) / 2, X = cx - SIDE / 2 / k, Y = cy - SIDE / 2 / k;
  /** Shares a pixel out over the spots it lies on. */
  const spread = (map: Float32Array, step: number, at: number, x: number, y: number) => {
    const u = (x - X) * k, v = (y - Y) * k, u1 = u + k, v1 = v + k;
    for (let r = Math.floor(v); r < v1; r++) {
      if (r < 0 || r >= SIDE) continue;
      const a = Math.min(v1, r + 1) - Math.max(v, r);
      for (let c = Math.floor(u); c < u1; c++) if (c >= 0 && c < SIDE) map[(r * SIDE + c) * step + at] += a * (Math.min(u1, c + 1) - Math.max(u, c));
    }
  };
  out.fill(0, 0, SIDE * SIDE * 2);
  for (let y = Math.max(0, Math.floor(Y)); y < Math.min(p.h, Y + SIDE / k); y++) for (let x = Math.max(0, Math.floor(X)); x < Math.min(p.w, X + SIDE / k); x++) {
    const at = y * p.w + x;
    if (p.map[at]) spread(out, 2, own(at) ? 0 : 1, x, y);
  }
  return { x: X, y: Y, k, measures: [h / size, w / size, pen / size, line ? Math.max(-2, Math.min(2, (line(cx) - cy) / size)) : 0, k * size / 18], add: (map, x, y) => spread(map, 1, 0, x, y) };
}

/** The network that says which ink belongs to a letter. Its weights are one small file (public/cutter.bin, made by tools/photo/cut.py). */
export type Cutter = {
  /** For n views: 2 × SIDE × SIDE numbers and five measures from `viewOf`, and the letter with its neighbours before and after, -1 for none. Gives SIDE × SIDE numbers each: above 0 the ink there is more likely the letter's than not. */
  cut(views: Float32Array, measures: Float32Array, names: Int32Array, n: number): Float32Array;
};
const SPOTS = SIDE * SIDE, MEASURES = 5, BATCH = 8;
/** Null in a browser that cannot add four numbers at once: there the letters stay as the matching cut them. */
export function makeCutter(file: ArrayBuffer): Cutter | null {
  const { layers: [names, ...layers] } = unpack<object>(file), { each, out: many, w } = names, more = 3 * each + MEASURES, net = quick(layers, SIDE, more, BATCH);
  return net && {
    cut(views, measures, who, n) {
      const out = new Float32Array(n * SPOTS), known = new Float32Array(n * more), step = net.wide / SPOTS;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < 3; j++) for (let k = 0, c = who[i * 3 + j]; k < each; k++) known[i * more + j * each + k] = w[k * many + (c < 0 ? many - 1 : c)];
        known.set(measures.subarray(i * MEASURES, (i + 1) * MEASURES), i * more + 3 * each);
      }
      for (let i = 0; i < n; i += BATCH) {
        const m = Math.min(BATCH, n - i), y = net.some(views.subarray(i * SPOTS * 2, (i + m) * SPOTS * 2), known.subarray(i * more, (i + m) * more), m);
        for (let k = 0; k < m * SPOTS; k++) out[i * SPOTS + k] = y[k * step];
      }
      return out;
    },
  };
}

/** From here on ink is the letter's. Two letters share it, as where strokes cross, only when the network is this sure of both. And ink nobody else wants goes to whoever comes closest, down to the last number. */
export const LIMIT = { share: 0.7, last: 0.25, whole: 0.9, gain: 0, /** Most a letter may cost that the matching had not found, and what it is worth to have it. */ find: 3.5, found: 4.6, /** Looks at the letters it changed once more, this many times. */ again: 1 };
const squash = (z: number) => 1 / (1 + Math.exp(-z));

/** A letter of the text that was not found, though others of its word were: the found letters around it, -1 for none, and the how manieth of how many missing ones it is there. */
type Lost = { at: number; line: number; prev: number; next: number; nth: number; of: number };
type Hint = readonly number[] | ((at: number) => boolean);
type Ask = { slot: number; hint: Hint; box?: Box };
/** Goes through all ink the network saw for a letter, with how likely it is the letter's. */
type Ink = (each: (at: number, x: number, y: number, chance: number) => void) => void;

/**
 * Cuts the letters out once more, ink by ink. The matching can only hand out whole pieces, but joined and touching letters
 * do not always come apart where a piece ends, and where strokes cross the ink belongs to both. The network looks at every
 * letter with its surroundings, knowing which letter it should be. Letters that are missing in a word are looked for in the
 * ink of their neighbours, then in ink nobody claims. A new cut counts only if the reader likes the letters it changes at
 * least as well as before, or better by `gain`; `look` gives its answers for groups of the pieces it is handed.
 */
export function recut(p: Pieces, a: Alignment, text: Text, cutter: Cutter, look: (p: Pieces) => Look, pen: number, size: number, gain = LIMIT.gain): { pieces: Pieces; alignment: Alignment } {
  const { matches, lines } = a, c = text.chars, { w, h } = p, n = matches.length;
  if (!n) return { pieces: p, alignment: a };
  const lost = LIMIT.find > 0 ? missing(a, text) : [], slots: { at: number; line: number }[] = [...matches, ...lost];
  const run = (asks: Ask[]): Ink[] => {
    const n = asks.length, seen = new Float32Array(n * SPOTS * 2), measures = new Float32Array(n * MEASURES), names = new Int32Array(n * 3).fill(-1), views = asks.map(({ slot, hint, box }, i) => {
      const { at, line } = slots[slot], v = viewOf(p, hint, pen, size, p.middles[line], seen.subarray(i * SPOTS * 2, (i + 1) * SPOTS * 2), box);
      measures.set(v.measures, i * MEASURES);
      names[i * 3] = c[at].cls;
      if (!c[at].space) names[i * 3 + 1] = c[at - 1].cls;
      if (at + 1 < c.length && !c[at + 1].space) names[i * 3 + 2] = c[at + 1].cls;
      return v;
    }), says = cutter.cut(seen, measures, names, n);
    return views.map(({ x: X, y: Y, k }, i) => (each) => {
      for (let y = Math.max(0, Math.floor(Y)); y < Math.min(h, Y + SIDE / k); y++) for (let x = Math.max(0, Math.floor(X)); x < Math.min(w, X + SIDE / k); x++) {
        const at = y * w + x;
        if (!p.map[at]) continue;
        // Between the spots around it, but only those with ink: about empty paper the network says nothing.
        const u = (x + 0.5 - X) * k - 0.5, v = (y + 0.5 - Y) * k - 0.5, u0 = Math.floor(u), v0 = Math.floor(v);
        let sum = 0, all = 0;
        for (let r = Math.max(0, v0); r < Math.min(SIDE, v0 + 2); r++) for (let s = Math.max(0, u0); s < Math.min(SIDE, u0 + 2); s++) {
          const spot = i * SPOTS + r * SIDE + s, part = (1 - Math.abs(u - s)) * (1 - Math.abs(v - r)) * (seen[spot * 2] + seen[spot * 2 + 1]);
          sum += part * says[spot], all += part;
        }
        each(at, x, y, all > 1e-6 ? squash(sum / all) : 0);
      }
    });
  };

  // Every pixel of ink gets a number, and one for its owners: 0 for nobody, else the first plus one, and for shared ink the second one too.
  const at = new Int32Array(w * h), N = slots.length + 1;
  let count = 0;
  for (let i = 0; i < at.length; i++) if (p.map[i]) at[i] = ++count;
  const sign = new Int32Array(count + 1);
  const code = (x: number, y: number) => (y < 0 ? x + 1 : Math.min(x, y) + 1 + (Math.max(x, y) + 1) * N), owners = (q: number) => (q < N ? [q - 1] : [(q % N) - 1, Math.floor(q / N) - 1]);
  // Whose each piece was. After an earlier cut one piece may belong to two letters.
  const olds = Array.from({ length: p.list.length + 1 }, (): number[] => []), was = new Int32Array(p.list.length + 1);
  matches.forEach((m, i) => m.pieces.forEach((q) => olds[q].push(i)));
  olds.forEach((o, q) => (was[q] = o.length ? code(o[0], o[1] ?? -1) : 0));
  /** The best answer for each letter so far. All ink goes to the letter that wants it most, or to two. */
  const wants = new Map<number, Ink>(), claim = () => {
    const who = new Int16Array(count * 2 + 2).fill(-1), want = new Float32Array(count * 2 + 2);
    for (const [i, go] of wants) go((px, _, __, q) => {
      const j = at[px] * 2;
      if (q > want[j]) (want[j + 1] = want[j]), (who[j + 1] = who[j]), (want[j] = q), (who[j] = i);
      else if (q > want[j + 1]) (want[j + 1] = q), (who[j + 1] = i);
    });
    for (let j = 1; j <= count; j++) sign[j] = want[2 * j] < LIMIT.last ? 0 : code(who[2 * j], want[2 * j + 1] >= LIMIT.share ? who[2 * j + 1] : -1);
  };
  /** Missing letters have several hints each; the reader says which answer looks most like the letter, if any does. */
  const least = new Map<number, number>(), seek = ({ slot }: Ask, ink: Ink) => {
    const spots = spotsOf(p, (each) => ink((px, x, y, q) => q >= 0.5 && each(px, x, y)));
    if (!spots) return;
    const { cost } = weigh(look(spots.pieces)([[1]]), spots.box, c[slots[slot].at].cls, lines[slots[slot].line]);
    if (cost < (least.get(slot) ?? LIMIT.find)) least.set(slot, cost), wants.set(slot, ink);
  };
  let asks: Ask[] = matches.map((m, slot) => ({ slot, hint: m.pieces })), known = n;
  lost.forEach(({ prev, next }, j) => {
    const near = [prev, next].filter((k) => k >= 0).map((k) => matches[k].pieces);
    for (const hint of near.length > 1 ? [...near, near.flat().sort((x, y) => x - y)] : near) asks.push({ slot: n + j, hint });
  });
  for (let round = 0; asks.length; round++) {
    run(asks).forEach((ink, i) => (i < known ? wants.set(asks[i].slot, ink) : seek(asks[i], ink)));
    claim();
    if (round >= LIMIT.again) break;
    // Looks again where something changed, now with the new cut as the hint.
    const touched = new Set<number>(), boxes = new Map<number, Box>();
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!at[i]) continue;
      const q = sign[at[i]];
      if (q !== was[p.map[i]]) for (const k of [...olds[p.map[i]], ...owners(q)]) if (k >= 0) touched.add(k);
      for (const k of owners(q)) {
        if (k < 0) continue;
        const b = boxes.get(k);
        if (!b) boxes.set(k, { x0: x, y0: y, x1: x, y1: y });
        else (b.x0 = Math.min(b.x0, x)), (b.x1 = Math.max(b.x1, x)), (b.y1 = y);
      }
    }
    asks = [...touched].filter((k) => boxes.has(k)).map((slot) => ({ slot, hint: (px) => owners(sign[at[px]]).includes(slot), box: boxes.get(slot) }));
    known = asks.length;
    lost.forEach((l, j) => {
      if (!wants.has(n + j)) for (const box of placesOf(l, c[l.at].cls, boxes, lines[l.line], size)) {
        // Ink there that nobody claims, if there is some, and the bare place.
        const free = (px: number) => !sign[at[px]] && px % w >= box.x0 && px % w <= box.x1, own = { x0: Infinity, y0: Infinity, x1: -1, y1: -1 };
        let much = 0;
        for (let y = Math.max(0, Math.floor(box.y0)); y <= Math.min(h - 1, box.y1); y++) for (let x = Math.max(0, Math.floor(box.x0)); x <= Math.min(w - 1, box.x1); x++) if (at[y * w + x] && free(y * w + x)) much++, (own.x0 = Math.min(own.x0, x)), (own.y0 = Math.min(own.y0, y)), (own.x1 = Math.max(own.x1, x)), (own.y1 = y);
        if (much > pen * pen) asks.push({ slot: n + j, hint: (px) => free(px) && px >= own.y0 * w && px < (own.y1 + 1) * w, box: own });
        asks.push({ slot: n + j, hint: [], box });
      }
    });
  }
  const parts = new Int32Array(count + 1), made = partsOf(p, at, sign, parts, pen);

  // Letters that gain or lose ink to each other stand or fall together.
  const total = slots.length, boss = Int32Array.from({ length: total }, (_, i) => i), top = (i: number): number => (boss[i] === i ? i : (boss[i] = top(boss[i]))), changed = new Uint8Array(total);
  for (const q of made) {
    if (q.sign === was[q.from]) continue;
    const all = [...olds[q.from], ...owners(q.sign)].filter((o) => o >= 0);
    for (const o of all) (changed[o] = 1), (boss[top(o)] = top(all[0]));
  }
  const build = (fresh: (group: number) => boolean): { pieces: Pieces; ids: number[][] } => {
    const ids = slots.map((): number[] => []), list: Piece[] = [], number = new Int32Array(made.length + 1), stay = new Map<number, number>(), map = new Int32Array(w * h);
    made.forEach((q, i) => {
      const old = olds[q.from], now = owners(q.sign), use = [...old, ...now].some((o) => o >= 0 && fresh(top(o)));
      // Where the old cut stands, its pieces stay as they were.
      if (!use && stay.has(q.from)) return void (number[i + 1] = stay.get(q.from)!);
      const id = (number[i + 1] = list.length + 1);
      if (!use) stay.set(q.from, id);
      list.push(use ? { id, line: p.list[q.from - 1].line, x0: w, y0: h, x1: 0, y1: 0, size: 0, mid: 0, prev: 0, next: 0 } : { ...p.list[q.from - 1], id });
      for (const o of use ? now : old) if (o >= 0) ids[o].push(id);
    });
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      if (!at[i]) continue;
      const id = (map[i] = number[parts[at[i]]]), q = list[id - 1];
      if (stay.get(p.map[i]) === id) continue;
      q.x0 = Math.min(q.x0, x), q.y0 = Math.min(q.y0, y), q.x1 = Math.max(q.x1, x), q.y1 = Math.max(q.y1, y), q.mid = (q.mid * q.size + x) / (q.size + 1), q.size++;
    }
    for (const q of list) if (q.prev + q.next) (q.prev = stay.get(q.prev) ?? 0), (q.next = stay.get(q.next) ?? 0);
    return { pieces: { ...p, map, list }, ids };
  };
  const all = build(() => true), unsure = [...changed.keys()].filter((i) => changed[i]), had = unsure.filter((i) => i < n), full = unsure.filter((i) => all.ids[i].length), cost = new Float64Array(total);
  const before = look(p)(had.map((i) => matches[i].pieces)), after = look(all.pieces)(full.map((i) => all.ids[i])), wide = had.length ? before.length / had.length : after.length / Math.max(1, full.length);
  const judge = (q: Pieces, i: number, ids: number[], rows: Float32Array, k: number) => weigh(rows.subarray(k * wide, (k + 1) * wide), boxOf(q, ids), c[slots[i].at].cls, lines[slots[i].line]), better = new Map<number, Omit<ReturnType<typeof weigh>, "cost">>();
  had.forEach((i, k) => (cost[top(i)] -= judge(p, i, matches[i].pieces, before, k).cost));
  full.forEach((i, k) => {
    const { cost: v, ...more } = judge(all.pieces, i, all.ids[i], after, k);
    cost[top(i)] += v - (i < n ? 0 : LIMIT.found), better.set(i, more);
  });
  // A letter that would lose all of its ink is no better than before.
  for (const i of unsure) if (!all.ids[i].length) cost[top(i)] = Infinity;
  const good = new Set(unsure.map(top).filter((g) => cost[g] <= -gain)), { pieces, ids } = build((g) => good.has(g));
  const out: Match[] = [], slotOf = new Map<Match, number>(), add = (m: Match, slot: number) => (out.push(m), slotOf.set(m, slot));
  matches.forEach((m, i) => {
    add({ ...m, ...(good.has(top(i)) ? better.get(i) : {}), pieces: ids[i] }, i);
    // Letters found on the way go in at their place in the text.
    lost.forEach(({ at, line, prev, next }, j) => {
      const k = n + j, b = better.get(k);
      if ((prev < 0 ? next : prev) === i && b && ids[k].length && good.has(top(k))) add({ at, ch: c[at].ch, line, pieces: ids[k], ...b, belief: b.chance * b.whole }, k);
    });
  });
  // How much of the ink a letter got, and of the ink it should have, the network expects to be the letter's.
  const owner = pieces.list.map((): number[] => []);
  ids.forEach((list, i) => list.forEach((q) => owner[q - 1].push(i)));
  for (const m of out) {
    const i = slotOf.get(m)!;
    let both = 0, any = 0;
    wants.get(i)?.((px, _, __, q) => (owner[pieces.map[px] - 1].includes(i) ? ((both += q), any++) : (any += q)));
    m.clear = any ? both / any : 0;
  }
  const owned = new Set(ids.flat());
  return { pieces, alignment: { ...a, matches: inOrder(out), left: pieces.list.filter((q) => !owned.has(q.id)).map((q) => q.id) } };
}

/** Letters found in a word stand after the letter before them; those missing at its start come before its first letter. */
function inOrder(m: Match[]): Match[] {
  for (let i = 1; i < m.length; i++) for (let k = i; k > 0 && m[k].line === m[k - 1].line && m[k].at < m[k - 1].at && m[k - 1].at - m[k].at < 12; k--) [m[k - 1], m[k]] = [m[k], m[k - 1]];
  return m;
}

/** Letters of the text that were not found although another letter of the same word was. */
function missing({ matches: m }: Alignment, { chars }: Text): Lost[] {
  const out: Lost[] = [], has = new Map(m.map((q, i) => [q.at, i]));
  for (let s = 0, e; s < chars.length; s = e) {
    for (e = s + 1; e < chars.length && !chars[e].space; ) e++;
    for (let i = s, prev = -1; i < e; i++) {
      if (has.has(i)) prev = has.get(i)!;
      else {
        let k = i;
        while (k < e && !has.has(k)) k++;
        const next = k < e ? has.get(k)! : -1;
        if (prev >= 0 || next >= 0) for (let j = i; j < k; j++) out.push({ at: j, line: m[prev < 0 ? next : prev].line, prev, next, nth: j - i, of: k - i });
        i = k - 1;
      }
    }
  }
  return out;
}
/** Where a missing letter would stand between its neighbours, or beside the only one. */
function placesOf({ prev, next, nth, of }: Lost, cls: number, boxes: Map<number, Box>, line: LineSize | undefined, size: number): Box[] {
  const l = boxes.get(prev), r = boxes.get(next);
  // Nobody knows how large a letter is that the reader never learned.
  if (!line || cls < 0 || (!l && !r)) return [];
  const [top, bottom, wide] = HEIGHTS[cls], xh = line.xHeight, W = wide * xh, mid = (b: Box) => (b.x0 + b.x1) / 2, x = l && r ? mid(l) + ((mid(r) - mid(l)) * (nth + 1)) / (of + 1) : l ? l.x1 + 0.1 * size + W * (nth + 0.5) : r!.x0 - 0.1 * size - W * (of - nth - 0.5), y = line.base(x);
  return [{ x0: x - W / 2, x1: x + W / 2, y0: y - top * xh, y1: y - bottom * xh }];
}

/** Some ink as a little page of its own, for the reader to look at: number 1 is that ink, 2 what is around it. Null when it is next to nothing. */
function spotsOf(p: Pieces, go: (each: (at: number, x: number, y: number) => void) => void): { pieces: Pieces; box: Box } | null {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }, mine: number[] = [];
  go((at, x, y) => {
    mine.push(at);
    box.x0 = Math.min(box.x0, x), box.y0 = Math.min(box.y0, y), box.x1 = Math.max(box.x1, x), box.y1 = Math.max(box.y1, y);
  });
  if (mine.length < 12) return null;
  const pad = Math.ceil(0.4 * Math.max(box.x1 - box.x0, box.y1 - box.y0)) + 12, X = Math.max(0, box.x0 - pad), Y = Math.max(0, box.y0 - pad), w = Math.min(p.w, box.x1 + pad) - X, h = Math.min(p.h, box.y1 + pad) - Y, map = new Int32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (p.map[(y + Y) * p.w + x + X]) map[y * w + x] = 2;
  for (const at of mine) map[(Math.floor(at / p.w) - Y) * w + (at % p.w) - X] = 1;
  const one = { id: 1, line: 0, x0: box.x0 - X, y0: box.y0 - Y, x1: box.x1 - X, y1: box.y1 - Y, size: mine.length, mid: 0, prev: 0, next: 0 };
  return { box, pieces: { ...p, map, w, h, list: [one], middles: p.middles.map((l) => (x: number) => l(x + X) - Y) } };
}

/** Bits of ink with one old piece and the same owners. A piece that is nearly all of one kind stays whole, because its edges are the sharper cut; specks go to what they touch most. */
function partsOf(p: Pieces, at: Int32Array, sign: Int32Array, parts: Int32Array, pen: number): { from: number; sign: number }[] {
  const { w, h, map } = p, tally = p.list.map(() => new Map<number, number>()), made: { from: number; sign: number; size: number; first: number }[] = [];
  for (let i = 0; i < map.length; i++) if (map[i]) tally[map[i] - 1].set(sign[at[i]], (tally[map[i] - 1].get(sign[at[i]]) ?? 0) + 1);
  const only = tally.map((t, k) => [...t].find(([, v]) => v >= LIMIT.whole * p.list[k].size)?.[0] ?? -1), stack: number[] = [];
  for (let i = 0; i < map.length; i++) if (map[i] && only[map[i] - 1] >= 0) sign[at[i]] = only[map[i] - 1];
  const around = [1, -1, w, -w], fill = (start: number) => {
    const from = map[start], own = sign[at[start]], id = made.length + 1, part = { from, sign: own, size: 0, first: start };
    parts[at[start]] = id, stack.push(start), made.push(part);
    while (stack.length) {
      const i = stack.pop()!;
      part.size++;
      for (const d of around) {
        const j = i + d;
        if (j < 0 || j >= w * h || !at[j] || parts[at[j]] || map[j] !== from || sign[at[j]] !== own || (Math.abs(d) === 1 && Math.floor(j / w) !== Math.floor(i / w))) continue;
        parts[at[j]] = id, stack.push(j);
      }
    }
  };
  for (let i = 0; i < map.length; i++) if (at[i] && !parts[at[i]]) fill(i);
  // Specks, smallest first.
  const pixels: number[][] = made.map(() => []), small = made.map((q, i) => ({ q, i })).filter(({ q }) => q.size < 0.5 * pen * pen).sort((x, y) => x.q.size - y.q.size);
  if (small.length) for (let i = 0; i < map.length; i++) if (at[i] && made[parts[at[i]] - 1].size < 0.5 * pen * pen) pixels[parts[at[i]] - 1].push(i);
  const to = Int32Array.from(made, (_, i) => i), end = (i: number): number => (to[i] === i ? i : end(to[i]));
  for (const { q, i } of small) {
    const touch = new Map<number, number>();
    for (const x of pixels[i]) for (const d of around) {
      const j = x + d;
      if (j < 0 || j >= w * h || !at[j] || map[j] !== q.from) continue;
      const o = end(parts[at[j]] - 1);
      if (o !== i) touch.set(o, (touch.get(o) ?? 0) + 1);
    }
    const [best] = [...touch].sort((x, y) => y[1] - x[1])[0] ?? [-1];
    if (best >= 0) to[i] = best;
  }
  const rank = new Int32Array(made.length), left = made.map((q, i) => ({ q, i })).filter(({ i }) => to[i] === i).sort((x, y) => x.q.from - y.q.from || (x.q.first % w) - (y.q.first % w));
  left.forEach(({ i }, k) => (rank[i] = k + 1));
  for (let j = 1; j < parts.length; j++) if (parts[j]) parts[j] = rank[end(parts[j] - 1)];
  return left.map(({ q }) => ({ from: q.from, sign: q.sign }));
}
