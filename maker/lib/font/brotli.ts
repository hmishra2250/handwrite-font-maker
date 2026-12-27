import { Bytes } from "./bytes";

/*
 * A small Brotli packer (RFC 7932). WOFF2 needs this format, and every browser can unpack it. In December 2026 Chrome
 * cannot make it, Safari makes files a sixth larger than this does, and Firefox is no faster, so all of them use this.
 *
 * The data is packed in blocks of like content. A block is a row of commands, each with some new bytes and then a
 * stretch to copy from further back. Numbers that are common in the block get short codes.
 */

/** How many further bits each class of lengths has: for new bytes, then for copies. Its first length follows from that. */
const NEW_BITS = [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 12, 14, 24], COPY_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 7, 8, 9, 10, 24];
const firsts = (from: number, bits: number[]) => bits.map((_, i) => bits.slice(0, i).reduce((n, b) => n + 2 ** b, from));
const NEW_FROM = firsts(0, NEW_BITS), COPY_FROM = firsts(2, COPY_BITS);
/** The class of every length. The last class takes all the rest. */
const classes = (from: number[]) => Uint8Array.from({ length: from[23] + 1 }, (_, n) => from.findLastIndex((f) => f <= n));
const NEW_CLASS = classes(NEW_FROM), COPY_CLASS = classes(COPY_FROM);
/** One code stands for the classes of both lengths, and, below 128, also for "from as far back as last time". */
function commandCode(fresh: number, copy: number, again: boolean): number {
  const low = ((fresh & 7) << 3) | (copy & 7);
  return again && fresh < 8 && copy < 16 ? (copy & 8) * 8 + low : [128, 192, 384, 256, 320, 512, 448, 576, 640][3 * (fresh >> 3) + (copy >> 3)] + low;
}

/** Distances up to 12 have codes of their own. Beyond, odd and even ones are kept apart, as font tables count in pairs of bytes. */
const DIRECT = 12, COMMANDS = 704, DISTANCES = 16 + DIRECT + 96;
function distanceCode(distance: number): { code: number; bits: number; rest: number } {
  if (distance <= DIRECT) return { code: 15 + distance, bits: 0, rest: 0 };
  const v = distance - 1 - DIRECT + 8, top = 30 - Math.clz32(v), half = (v >> top) & 1;
  return { code: 16 + DIRECT + ((2 * (top - 2) + half) << 1) + (v & 1), bits: top - 1, rest: (v - ((2 + half) << top)) >> 1 };
}
/** The first 16 codes: the last four distances, then the last and the one before it with a small change. */
const NEAR_WHICH = [0, 1, 2, 3, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1], NEAR_CHANGE = [0, 0, 0, 0, -1, 1, -2, 2, -3, 3, -1, 1, -2, 2, -3, 3];

type Command = { at: number; fresh: number; copy: number; code: number; distance: number };
/** What each number costs in bits. New bytes are added up along the data. */
type Prices = { bytes: Float64Array; commands: ArrayLike<number>; distances: ArrayLike<number> };

export function brotli(data: Uint8Array, cuts: number[]): Uint8Array<ArrayBuffer> {
  const out = new Bits(), ends = [...new Set([...cuts, data.length])].filter((c) => c > 0).sort((a, b) => a - b), matches = findMatches(data);
  const REACH_4_MB = 11;
  out.write(REACH_4_MB, 4);
  if (!ends.length) out.write(3, 2);
  // The last four distances, latest first, carry over from block to block.
  let from = 0, recent = [4, 11, 15, 16];
  for (const to of ends) {
    recent = block(out, data, from, to, matches, recent);
    from = to;
  }
  return out.done();
}

/** Bits are filled into bytes from the lowest up. */
class Bits {
  private out = new Bytes();
  private held = 0;
  private count = 0;
  write(value: number, bits: number): void {
    for (; bits > 0; bits -= 16, value = Math.floor(value / 65536)) {
      const n = Math.min(16, bits);
      this.held |= (value & ((1 << n) - 1)) << this.count;
      for (this.count += n; this.count >= 8; this.count -= 8, this.held >>>= 8) this.out.u8(this.held);
    }
  }
  done(): Uint8Array<ArrayBuffer> {
    if (this.count) this.out.u8(this.held);
    return this.out.done();
  }
}

/** A stretch this long is taken whole, without looking for anything better inside it. */
const LONG = 64;
/** For every place in the data, the earlier places that go on alike: longer and longer stretches, from further and further back. */
function findMatches(data: Uint8Array): number[][] {
  const TRIES = 32, latest = new Int32Array(1 << 15).fill(-1), before = new Int32Array(data.length), all: number[][] = [];
  for (let at = 0; at < data.length; at++) {
    const key = Math.imul((data[at] << 16) | (data[at + 1] << 8) | data[at + 2], 0x9e3779b1) >>> 17, found: number[] = [], [length = 0, distance = 0] = all[at - 1] ?? [];
    // Inside a long stretch, the rest of it is all that is offered.
    if (length > LONG) found.push(length - 1, distance);
    else for (let old = latest[key], best = 2, tries = TRIES; old >= 0 && tries--; old = before[old]) {
      if (data[old + best] !== data[at + best]) continue;
      const longer = alike(data, old, at, data.length);
      if (longer <= best) continue;
      if (longer > LONG) found.length = 0;
      found.push(longer, at - old);
      best = longer;
      if (longer > LONG) break;
    }
    before[at] = latest[key];
    latest[key] = at;
    all.push(found);
  }
  return all;
}
function alike(data: Uint8Array, a: number, b: number, end: number): number {
  const start = b;
  for (; b < end && data[a] === data[b]; b++) a++;
  return b - start;
}

function block(out: Bits, data: Uint8Array, from: number, to: number, matches: number[][], recent: number[]): number[] {
  // The best way to cut up a block depends on the prices, and the prices on how it is cut up. A second go is enough.
  const draft = tally(data, cheapest(data, from, to, matches, recent, firstPrices(data, from, to)).commands, to), each = draft.bytes.map(price);
  const prices = { bytes: addUp(from, to, (i) => each[draft.map[view(draft.view, data[i - 1], data[i - 2])]][data[i]]), commands: price(draft.commands), distances: price(draft.distances) };
  const plan = cheapest(data, from, to, matches, recent, prices), counts = tally(data, plan.commands, to), { view: kind, map } = counts;
  const bytes = counts.bytes.map((c) => makeCode(c)), commands = makeCode(counts.commands), distances = makeCode(counts.distances);

  const last = to === data.length, length = to - from - 1, nibbles = length < 1 << 16 ? 4 : length < 1 << 20 ? 5 : 6;
  out.write(last ? 1 : 0, last ? 2 : 1);
  out.write(nibbles - 4, 2);
  out.write(length, 4 * nibbles);
  if (!last) out.write(0, 1); // packed, not stored
  out.write(0, 3); // no further split of bytes, commands or distances
  out.write(1, 2); // odd and even distances apart
  out.write(DIRECT >> 1, 4);
  out.write(kind, 2);
  writeCount(out, bytes.length);
  if (bytes.length > 1) {
    const uses = Array(bytes.length).fill(0);
    map.forEach((k) => uses[k]++);
    const code = makeCode(uses);
    out.write(0, 1);
    writeCode(out, code);
    map.forEach((k) => put(out, code, k));
    out.write(0, 1);
  }
  writeCount(out, 1);
  for (const code of [...bytes, commands, distances]) writeCode(out, code);

  for (const { at, fresh, copy, code, distance } of plan.commands) {
    const a = NEW_CLASS[Math.min(fresh, NEW_FROM[23])], b = COPY_CLASS[Math.min(copy, COPY_FROM[23])], command = commandCode(a, b, code === 0);
    put(out, commands, command);
    out.write(fresh - NEW_FROM[a], NEW_BITS[a]);
    out.write(copy - COPY_FROM[b], COPY_BITS[b]);
    for (let i = at; i < at + fresh; i++) put(out, bytes[map[view(kind, data[i - 1], data[i - 2])]], data[i]);
    if (command < 128 || at + fresh === to) continue;
    const far = distanceCode(distance);
    put(out, distances, code < 0 ? far.code : code);
    if (code < 0) out.write(far.rest, far.bits);
  }
  return plan.recent;
}

/**
 * Finds the row of commands that costs least. Going through the block, every place remembers the cheapest command that
 * ends there, and hands on to the places it can reach. Only the most promising places to start from are kept in view.
 */
function cheapest(data: Uint8Array, from: number, to: number, matches: number[][], recent: number[], prices: Prices): { commands: Command[]; recent: number[] } {
  const STARTS = 3, SURE = 48, n = to - from, { bytes } = prices;
  const cost = new Float64Array(n + 1).fill(Infinity), start = new Int32Array(n + 1), size = new Int32Array(n + 1), how = new Int8Array(n + 1), far = new Int32Array(n + 1), last = new Int32Array(4 * n + 4);
  const starts: number[] = [], worth = (s: number) => cost[s] - bytes[s];
  cost[0] = 0;
  last.set(recent);
  for (let p = 0; p <= n; p++) {
    if (cost[p] < Infinity) {
      if (p) {
        const old = 4 * start[p], four = [last[old], last[old + 1], last[old + 2], last[old + 3]];
        last.set(how[p] ? [far[p], four[0], four[1], four[2]] : four, 4 * p);
      }
      let i = starts.length;
      while (i && worth(starts[i - 1]) > worth(p)) i--;
      starts.splice(i, 0, p);
      if (starts.length > STARTS) starts.pop();
    }
    if (p === n) break;
    const at = from + p, found = matches[at];
    let reach = 0;
    for (let rank = 0; rank < starts.length; rank++) {
      const s = starts[rank];
      const fresh = p - s, a = NEW_CLASS[Math.min(fresh, NEW_FROM[23])], sofar = cost[s] + bytes[p] - bytes[s] + NEW_BITS[a];
      let best = 1;
      const offer = (longest: number, distance: number, code: number, price: number) => {
        // Very long stretches are taken whole; of others, any part may do.
        for (let length = longest; length > best; length = length > SURE ? Math.max(SURE, best) : length - 1) {
          const b = COPY_CLASS[Math.min(length, COPY_FROM[23])], command = commandCode(a, b, code === 0), total = sofar + prices.commands[command] + COPY_BITS[b] + (command < 128 ? 0 : price);
          if (total >= cost[p + length]) continue;
          cost[p + length] = total;
          start[p + length] = s;
          size[p + length] = length;
          how[p + length] = code;
          far[p + length] = distance;
        }
        best = Math.max(best, longest);
        reach = Math.max(reach, best);
      };
      for (let k = 0; k < (rank ? 4 : 16); k++) {
        const distance = last[4 * s + NEAR_WHICH[k]] + NEAR_CHANGE[k];
        if (distance <= 0 || distance > at || at + best >= to || data[at + best] !== data[at + best - distance]) continue;
        offer(alike(data, at - distance, at, to), distance, k, prices.distances[k]);
      }
      if (!rank) for (let i = 0; i < found.length; i += 2) {
        const { code, bits } = distanceCode(found[i + 1]);
        offer(Math.min(found[i], to - at), found[i + 1], -1, prices.distances[code] + bits);
      }
    }
    if (reach > LONG) p += reach - 1;
  }

  // A block may end with new bytes. Their command names a copy as well, which is never read.
  const NO_COPY = 4, ending = (s: number) => {
    const a = NEW_CLASS[Math.min(n - s, NEW_FROM[23])];
    return s === n ? cost[n] : worth(s) + bytes[n] + NEW_BITS[a] + prices.commands[commandCode(a, COPY_CLASS[NO_COPY], true)];
  };
  const end = starts.reduce((a, b) => (ending(b) < ending(a) ? b : a)), commands: Command[] = end < n ? [{ at: from + end, fresh: n - end, copy: NO_COPY, code: 0, distance: 0 }] : [];
  for (let p = end; p > 0; p = start[p]) commands.push({ at: from + start[p], fresh: p - size[p] - start[p], copy: size[p], code: how[p], distance: far[p] });
  return { commands: commands.reverse(), recent: [...last.subarray(4 * end, 4 * end + 4)] };
}

/** Before anything is known: bytes by how common they are, short lengths and near distances cheaper than others. */
function firstPrices(data: Uint8Array, from: number, to: number): Prices {
  const counts = new Float64Array(256);
  for (let i = from; i < to; i++) counts[data[i]]++;
  const all = price(counts);
  return { bytes: addUp(from, to, (i) => all[data[i]]), commands: Array.from({ length: COMMANDS }, (_, i) => Math.log2(11 + i)), distances: Array.from({ length: DISTANCES }, (_, i) => Math.log2(20 + i)) };
}
function addUp(from: number, to: number, of: (i: number) => number): Float64Array {
  const out = new Float64Array(to - from + 1);
  for (let i = from; i < to; i++) out[i - from + 1] = out[i - from] + of(i);
  return out;
}
/** What each symbol costs in bits, given how common it is. One not used so far costs a little more than the rarest. */
function price(counts: ArrayLike<number>): Float64Array {
  let total = 0;
  for (let i = 0; i < counts.length; i++) total += counts[i];
  return Float64Array.from(counts, (n) => (n ? Math.log2(total / n) : Math.log2(total + 1) + 3));
}

/** Sizes of a byte as a number with a sign: 0, small, middling, large, and the same below zero. */
const SIZES = Uint8Array.from({ length: 256 }, (_, b) => (b === 0 ? 0 : b < 16 ? 1 : b < 64 ? 2 : b < 128 ? 3 : b < 192 ? 4 : b < 240 ? 5 : b < 255 ? 6 : 7));
/** What came before says something about the next byte. A view sorts it into 64 cases, by the last byte or by the last two. */
const LOW_BITS = 0, HIGH_BITS = 1, BOTH_SIZES = 3;
const view = (kind: number, last: number, before: number) => (kind === LOW_BITS ? last & 63 : kind === HIGH_BITS ? last >> 2 : (SIZES[last] << 3) | SIZES[before]);

type Counts = { view: number; map: number[]; bytes: Float64Array[]; commands: Float64Array; distances: Float64Array };
/** Counts how often each symbol is used, with bytes split up by the view that tells most. */
function tally(data: Uint8Array, plan: Command[], to: number): Counts {
  const commands = new Float64Array(COMMANDS), distances = new Float64Array(DISTANCES);
  for (const { at, fresh, copy, code, distance } of plan) {
    const command = commandCode(NEW_CLASS[Math.min(fresh, NEW_FROM[23])], COPY_CLASS[Math.min(copy, COPY_FROM[23])], code === 0);
    commands[command]++;
    if (command >= 128 && at + fresh < to) distances[code < 0 ? distanceCode(distance).code : code]++;
  }
  const views = [LOW_BITS, HIGH_BITS, BOTH_SIZES].map((kind) => {
    const cases = Array.from({ length: 64 }, () => new Float64Array(256));
    for (const { at, fresh } of plan) for (let i = at; i < at + fresh; i++) cases[view(kind, data[i - 1], data[i - 2])][data[i]]++;
    return { view: kind, ...group(cases) };
  });
  return { ...views.reduce((a, b) => (b.bits < a.bits ? b : a)), commands, distances };
}

/** Cases that look alike share a code, as describing one for each of 64 cases would cost more than it saves. */
function group(cases: Float64Array[]): { map: number[]; bytes: Float64Array[]; bits: number } {
  const groups: Float64Array[] = [], sizes: number[] = [], map: number[] = Array(64).fill(0), totals = cases.map((c) => c.reduce((a, b) => a + b, 0));
  for (const i of [...cases.keys()].filter((k) => totals[k]).sort((a, b) => totals[b] - totals[a])) {
    let best = groups.length, least = bitsFor(cases[i]);
    groups.forEach((g, k) => {
      const more = bitsFor(g, cases[i]) - sizes[k];
      if (more < least) [best, least] = [k, more];
    });
    groups[best] = groups[best] ? groups[best].map((n, b) => n + cases[i][b]) : cases[i];
    sizes[best] = bitsFor(groups[best]);
    map[i] = best;
  }
  return { map, bytes: groups.length ? groups : [cases[0]], bits: sizes.reduce((a, b) => a + b, 0) };
}
/** Roughly the bits these bytes take with a code of their own, its description included. */
function bitsFor(counts: Float64Array, more?: Float64Array): number {
  let total = 0, sum = 0, kinds = 0;
  for (let i = 0; i < 256; i++) {
    const n = counts[i] + (more ? more[i] : 0);
    if (!n) continue;
    total += n;
    sum += n * Math.log2(n);
    kinds++;
  }
  return total * Math.log2(total) - sum + 30 + 4 * kinds;
}

/** Short codes: for every symbol the number of bits and the bits themselves, lowest first. */
type Code = { used: number[]; lengths: Uint8Array; bits: Uint16Array };
const put = (out: Bits, code: Code, symbol: number) => out.write(code.bits[symbol], code.lengths[symbol]);

/** Huffman's method: the two rarest symbols are joined, again and again, and every join makes their codes one bit longer. */
function makeCode(counts: ArrayLike<number>, longest = 15): Code {
  const used = Array.from(counts, (_, s) => s).filter((s) => counts[s]), lengths = new Uint8Array(counts.length), bits = new Uint16Array(counts.length), k = used.length;
  const rising = used.slice().sort((a, b) => counts[a] - counts[b]);
  // When a code gets too long, the rarest symbols are counted as less rare.
  for (let least = 1, done = k < 2; !done; least *= 2) {
    const weight = rising.map((s) => Math.max(counts[s], least)), parent: number[] = [], depth: number[] = [];
    let leaf = 0, joined = k;
    const next = () => (leaf < k && (joined === weight.length || weight[leaf] <= weight[joined]) ? leaf++ : joined++);
    while (weight.length < 2 * k - 1) {
      const a = next(), b = next();
      parent[a] = parent[b] = weight.length;
      weight.push(weight[a] + weight[b]);
    }
    depth[2 * k - 2] = 0;
    for (let i = 2 * k - 3; i >= 0; i--) depth[i] = depth[parent[i]] + 1;
    rising.forEach((s, i) => (lengths[s] = depth[i]));
    done = depth[0] <= longest;
  }
  for (let length = 1, code = 0; length <= longest; length++, code <<= 1) for (const s of used) {
    if (lengths[s] !== length) continue;
    for (let i = 0; i < length; i++) bits[s] |= ((code >> i) & 1) << (length - 1 - i);
    code++;
  }
  return { used, lengths, bits };
}

/** Describes a code to the reader: by naming the symbols when they are few, or else by the length of every one. */
function writeCode(out: Bits, { used, lengths }: Code): void {
  if (used.length < 5) {
    const named = used.length ? used.slice().sort((a, b) => lengths[a] - lengths[b] || a - b) : [0];
    out.write(1, 2);
    out.write(named.length - 1, 2);
    named.forEach((s) => out.write(s, Math.ceil(Math.log2(lengths.length))));
    if (named.length === 4) out.write(lengths[named[0]] === 1 ? 1 : 0, 1);
    return;
  }
  // The lengths are packed too. Two symbols stand for runs: 16 for more of the same, 17 for more zeros.
  const SAME = 16, ZEROS = 17, steps: [symbol: number, more: number][] = [], end = used.at(-1)! + 1;
  let previous = 8;
  for (let i = 0, run: number; i < end; i += run) {
    const length = lengths[i];
    for (run = 1; i + run < end && lengths[i + run] === length; ) run++;
    let left = run;
    if (length && length !== previous) {
      steps.push([length, 0]);
      previous = length;
      left--;
    }
    if (left < 3) for (; left; left--) steps.push([length, 0]);
    else {
      const [symbol, base] = length ? [SAME, 4] : [ZEROS, 8], digits: [number, number][] = [];
      for (left -= 3; left >= 0; left = Math.floor(left / base) - 1) digits.unshift([symbol, left % base]);
      steps.push(...digits);
    }
  }
  const counts = Array(18).fill(0);
  steps.forEach(([s]) => counts[s]++);
  const code = makeCode(counts, 5), one = code.used.length === 1;
  const sizes = [1, 2, 3, 4, 0, 5, 17, 6, 16, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((s) => (one ? +(s === code.used[0]) : code.lengths[s])), skip = sizes[0] || sizes[1] ? 0 : sizes[2] ? 2 : 3;
  out.write(skip, 2);
  for (const size of sizes.slice(skip, one ? 18 : sizes.findLastIndex((n) => n > 0) + 1)) out.write([0, 7, 3, 2, 1, 15][size], [2, 4, 3, 2, 2, 4][size]);
  for (const [s, more] of steps) {
    put(out, code, s);
    if (s >= SAME) out.write(more, s - 14);
  }
}
/** A number from 1 to 256. */
function writeCount(out: Bits, n: number): void {
  if (n < 2) return out.write(0, 1);
  const bits = 31 - Math.clz32(n - 1);
  out.write(1 + 2 * bits, 4);
  out.write(n - 1 - (1 << bits), bits);
}
