import { blur, extreme, mapF, percentile, shrink, type AnyMap, type Map8, type MapF } from "./raster";

/** Yes/no for blocks of `step` pixels: is this part of the picture on the sheet? */
export type Mask = { on: Map8; step: number };
/**
 * Where the pen went: near 0 for bare paper, up to 1 for black, and exactly 0 outside the sheet. The light on the paper
 * is taken from the paper around each spot, so shadows, dim corners and yellow lamps drop out. `reach` must be more than
 * half the thickest pen line.
 */
export function inkOf(light: AnyMap, reach: number, inside?: Mask): { ink: MapF; noise: number; /** Brightness of the bare paper, `k` pixels to a cell. */ paper: MapF; k: number } {
  const { w, h } = light, k = reach >= 6 && Math.min(w, h) > 200 ? 2 : 1, small = k > 1 ? blur(shrink(light, k), 0.6) : blur(toF(light), 1.1), r = Math.ceil(reach / k);
  // Brightest nearby, then darkest of that: lines vanish, while the rim of a shadow stays where it is.
  const paper = blur(extreme(extreme(small, r, true), r, false), 1.5 / k + 0.2), ink = mapF(w, h), shift = (k - 1) / 2;
  for (let y = 0, i = 0; y < h; y++) {
    const Y = Math.min(paper.h - 1, Math.max(0, (y - shift) / k)), y0 = Math.min(paper.h - 2, Math.floor(Y)), fy = Y - y0, row = y0 * paper.w, m = inside && Math.min(inside.on.h - 1, Math.floor(y / inside.step)) * inside.on.w;
    for (let x = 0; x < w; x++, i++) {
      if (inside && !inside.on.d[m! + Math.min(inside.on.w - 1, Math.floor(x / inside.step))]) continue;
      const X = Math.min(paper.w - 1, Math.max(0, (x - shift) / k)), x0 = Math.min(paper.w - 2, Math.floor(X)), fx = X - x0, j = row + x0;
      const p = (paper.d[j] * (1 - fx) + paper.d[j + 1] * fx) * (1 - fy) + (paper.d[j + paper.w] * (1 - fx) + paper.d[j + paper.w + 1] * fx) * fy;
      // Pure white paper must not look like a place outside the sheet.
      ink.d[i] = 1 - light.d[i] / Math.max(8, p) || 1e-6;
    }
  }
  const every = Math.max(1, Math.round(ink.d.length / 40000)), some: number[] = [];
  for (let i = 0; i < ink.d.length; i += every) if (ink.d[i] !== 0) some.push(ink.d[i]);
  const usual = percentile(some, 0.5), noise = Math.max(0.004, percentile(some.map((v) => Math.abs(v - usual)), 0.5) * 1.48);
  for (let i = 0; i < ink.d.length; i++) if (ink.d[i] !== 0) ink.d[i] = Math.max(1e-6, ink.d[i] - usual);
  return { ink, noise, paper, k };
}
const toF = (m: AnyMap): MapF => (m.d instanceof Float32Array ? (m as MapF) : { w: m.w, h: m.h, d: Float32Array.from(m.d) });

/** Middle one of the first n values, which end up in order. */
function middle(v: Float32Array, n: number): number {
  for (let i = 1; i < n; i++) {
    const x = v[i];
    let j = i - 1;
    for (; j >= 0 && v[j] > x; j--) v[j + 1] = v[j];
    v[j + 1] = x;
  }
  return v[n >> 1];
}

/** A printed line on the paper: where it runs, one point per strip of the picture, how dark it is there and how many pixels wide. */
export type Rule = { at: { x: number; y: number }[]; dark: number; wide: number };

/**
 * Finds the printed lines of ruled or squared paper. In a strip of the picture a line darkens every column at the same
 * height, while handwriting darkens only a few, so the middle value along the line's direction shows the line alone. `thick` is the most pixels a line can be wide.
 */
export function findRules(ink: MapF, noise: number, thick = 9, strip = 110): Rule[] {
  const { w, h, d } = ink, n = Math.max(2, Math.round(w / strip)), width = Math.floor(w / n), cap = 0.3;
  // Leans are tried in steps of 1/150; first every third one, then the ones between the best.
  const slopes = Array.from({ length: 61 }, (_, i) => (i - 30) / 150), BLOCK = 6, blocks = Math.floor(width / BLOCK), cells = new Float32Array(blocks * h);
  const bits: Bit[] = [], peaks: Peak[][] = [], sums = new Float32Array(h), values = new Float32Array(Math.ceil(width / 2));
  // Seen at an angle, lines lean differently at the top and the bottom, so the lean is found band by band.
  const bands = Math.max(1, Math.round(h / 180)), tall = h / bands;
  const leans: ((y: number) => number)[] = [];
  let last = new Float32Array(bands);
  for (let s = 0; s < n; s++) {
    const x0 = s * width, xc = x0 + width / 2, energy = slopes.map((): Float32Array | null => null);
    for (let c = 0; c < blocks; c++) for (let y = 0; y < h; y++) {
      let v = 0;
      for (let i = y * w + x0 + c * BLOCK, e = i + BLOCK; i < e; i++) v += d[i] < cap ? d[i] : cap;
      cells[c * h + y] = v;
    }
    const measure = (k: number) => {
      if (k < 0 || k >= slopes.length || energy[k]) return;
      sums.fill(0);
      for (let c = 0; c < blocks; c++) {
        const dy = Math.round(slopes[k] * ((c + 0.5) * BLOCK - width / 2)), at = c * h + dy;
        for (let y = Math.max(0, -dy), end = Math.min(h, h - dy); y < end; y++) sums[y] += cells[at + y];
      }
      const e = (energy[k] = new Float32Array(bands));
      for (let y = 1; y < h; y++) e[Math.min(bands - 1, Math.floor(y / tall))] += (sums[y] - sums[y - 1]) ** 2;
    };
    for (let k = 0; k < slopes.length; k += 3) measure(k);
    for (const k of last.map((_, b) => energy.reduce((m, e, i) => (e && e[b] > energy[m]![b] ? i : m), 0))) for (let i = k - 2; i <= k + 2; i++) measure(i);
    // Each band also listens to its neighbours and to the strip before.
    const lean = last.map((before, b) => {
      let best = -1, slope = 0;
      slopes.forEach((m, k) => {
        const n = energy[k];
        if (!n) return;
        const e = (n[b] + 0.35 * ((n[b - 1] ?? 0) + (n[b + 1] ?? 0))) * (s ? 1 - 0.3 * Math.min(1, Math.abs(m - before) * 8) : 1);
        if (e > best) [best, slope] = [e, m];
      });
      return slope;
    });
    last = lean;
    const slopeAt = (y: number) => {
      const c = Math.min(bands - 1, Math.max(0, y / tall - 0.5)), i = Math.floor(c), j = Math.min(bands - 1, i + 1);
      return lean[i] + (lean[j] - lean[i]) * (c - i);
    };
    leans.push(slopeAt);
    const p = new Float32Array(h);
    for (let y = 0; y < h; y++) {
      const slope = slopeAt(y);
      let k = 0;
      for (let u = 1; u < width; u += 4) {
        const Y = y + slope * (u - width / 2), y0 = Math.floor(Y);
        if (y0 < 0 || y0 + 1 >= h) continue;
        const i = y0 * w + x0 + u, f = Y - y0;
        if (d[i] !== 0) values[k++] = d[i] * (1 - f) + d[i + w] * f;
      }
      if (k > width / 12) p[y] = middle(values, k);
    }
    const floor = percentile(p, 0.5), spread = percentile(p.map((v) => Math.abs(v - floor)), 0.5) * 1.48, least = floor + Math.max(0.012, 5 * spread, noise * 0.5), found: Peak[] = [];
    for (let y = 2; y < h - 2; y++) {
      if (p[y] < least || p[y] < p[y - 1] || p[y] <= p[y + 1]) continue;
      // A line is thin: it must have dropped to half within a few pixels on both sides.
      const half = floor + (p[y] - floor) / 2;
      let up = y, down = y;
      while (up > 0 && p[up] > half) up--;
      while (down < h - 1 && p[down] > half) down++;
      if (down - up > thick) continue;
      const bend = p[y - 1] - 2 * p[y] + p[y + 1];
      found.push({ strip: s, x: xc, y: y + (bend ? (0.5 * (p[y - 1] - p[y + 1])) / bend : 0), dark: p[y] - floor, slope: slopeAt(y), wide: down - up - 1 });
    }
    peaks.push(found);
    // How wide printed lines are here says how far to look beside them.
    bits.push(...thinBits(ink, x0, width, slopeAt, Math.max(0.03, 4 * noise), 3 + Math.round(percentile(found.map((q) => q.wide), 0.5) || 3)));
  }
  const rules: Rule[] = [], chains = link(peaks, width);
  /** How much a line at height y rises or falls from one strip to the next, as its neighbours show it: printed lines run side by side. */
  const beside = (own: Peak[], y: number, from: number, to: number): number | null => {
    let up: [number, number] | null = null, down: [number, number] | null = null;
    for (const c of chains) {
      if (c === own) continue;
      const a = seenAt(c, from), b = seenAt(c, to);
      if (a === null || b === null) continue;
      if (a <= y && (!up || a > up[0])) up = [a, b - a];
      if (a > y && (!down || a < down[0])) down = [a, b - a];
    }
    return up && down ? up[1] + ((down[1] - up[1]) * (y - up[0])) / (down[0] - up[0]) : (up ?? down)?.[1] ?? null;
  };
  // A line that could not be followed in the middle comes as two chains. The first one is carried on over the second.
  const taken = new Set<Peak>();
  for (const chain of chains) {
    if (2 * chain.filter((q) => taken.has(q)).length > chain.length) continue;
    // Printed lines run right across the sheet, also where writing sits on them, so carry this one on to both sides.
    const dark = percentile(chain.map((c) => c.dark), 0.5), wide = percentile(chain.map((c) => c.wide), 0.5), at = chain.map(({ x, y }) => ({ x, y }));
    for (const way of [-1, 1]) {
      let { strip: t, y } = way < 0 ? chain[0] : chain[chain.length - 1];
      while (t + way >= 0 && t + way < n) {
        y += beside(chain, y, t, t + way) ?? (way * width * (leans[t](y) + leans[t + way](y))) / 2;
        t += way;
        const near = peaks[t].filter((q) => Math.abs(q.y - y) < 4).sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0];
        if (near) {
          taken.add(near);
          y = near.y;
        }
        at[way < 0 ? "unshift" : "push"]({ x: t * width + width / 2, y });
      }
    }
    // Where the line was not seen as a whole, bits of it say how far off the guess is.
    for (const p of at) {
      if (chain.some((c) => c.x === p.x)) continue;
      const near = bits.filter((b) => Math.abs(b.x - p.x) < width * 0.6 && Math.abs(b.y - p.y) < 6 && b.dark < 1.8 * dark), long = near.reduce((sum, b) => sum + b.long, 0);
      if (long >= 14) p.y += near.reduce((sum, b) => sum + (b.y - p.y) * b.long, 0) / long;
    }
    const seen = visible(ink, { at, dark, wide });
    if (seen.share > 0.66 && seen.long > w * 0.12) rules.push({ at, dark, wide });
  }
  return [...rules, ...hiddenRules(ink, rules, bits, Array.from({ length: n }, (_, s) => s * width + width / 2))];
}

/** The piece of a line in one strip: its height in the middle, how dark and wide it is, and the lean of the picture there. */
export type Peak = { strip: number; x: number; y: number; dark: number; slope: number; wide: number; used?: boolean };
/** Joins the pieces of each line from strip to strip. */
export function link(peaks: Peak[][], width: number): Peak[][] {
  const n = peaks.length, chains: Peak[][] = [];
  for (let s = 0; s < n; s++) for (const start of peaks[s]) {
    if (start.used) continue;
    const chain = [start];
    start.used = true;
    for (let t = s + 1, gap = 0; t < n && gap < 3; t++) {
      const from = chain[chain.length - 1], y = goesTo(chain, t, from.y + from.slope * (t - from.strip) * width), dark = percentile(chain.map((c) => c.dark), 0.5);
      // Writing on a line makes it darker there, but a smudge is no line, or it would take the pieces of a real one that it meets.
      let near: Peak | null = null, least = 2.5 + 2 * (t - from.strip);
      for (const q of peaks[t]) {
        const off = Math.abs(q.y - y) + 1.5 * Math.abs(Math.log2(q.dark / dark));
        if (!q.used && off < least && q.dark < 3 * dark && q.dark > dark / 3) [near, least] = [q, off];
      }
      if (near) {
        near.used = true;
        chain.push(near);
        gap = 0;
      } else gap++;
    }
    const span = chain[chain.length - 1].strip - chain[0].strip + 1;
    if (span >= Math.max(3, n * 0.35) && chain.length >= span * 0.6) chains.push(chain);
  }
  return chains;
}
/** Where a chain goes on in a later strip: its last finds tell better than the last one alone, which may be writing. `lean` is where the lean of the picture there points. */
function goesTo(chain: { strip: number; y: number }[], strip: number, lean: number): number {
  const v = chain.slice(-5), n = v.length, mid = (q: number[]) => q.sort((a, b) => a - b)[q.length >> 1];
  if (n < 3) return lean;
  const slope = mid(v.flatMap((a, i) => v.slice(i + 1).map((b) => (b.y - a.y) / (b.strip - a.strip)))), level = mid(v.map((a) => a.y + slope * (strip - a.strip)));
  return mid([lean, level, v[n - 1].y + slope * (strip - v[n - 1].strip)]);
}
/** Height of a chain of finds in one strip, or null outside of it. */
function seenAt(chain: { strip: number; y: number }[], strip: number): number | null {
  const i = chain.findIndex((q) => q.strip >= strip);
  if (i < 0 || (i === 0 && chain[0].strip > strip)) return null;
  const b = chain[i], a = chain[i - 1];
  return b.strip === strip || !a ? b.y : a.y + ((b.y - a.y) * (strip - a.strip)) / (b.strip - a.strip);
}
const heightAt = (r: Rule, x: number) => {
  let i = 1;
  while (i < r.at.length - 1 && r.at[i].x < x) i++;
  const a = r.at[i - 1], b = r.at[i];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
};
/** Of all places where nothing is written over it, how many show the line? A row of letters only looks like a line: it is missing between the letters. */
function visible({ w, h, d }: MapF, rule: Rule): { share: number; long: number } {
  const far = Math.round(rule.wide) + 3;
  let there = 0, gone = 0;
  for (let x = 1; x < w; x += 3) {
    const y = Math.round(heightAt(rule, x));
    if (y < far + 2 || y > h - far - 3) continue;
    const i = y * w + x;
    if (d[i] === 0) continue;
    const v = Math.max(d[i - w], d[i], d[i + w]), beside = Math.max(d[i - far * w], d[i - (far + 1) * w], d[i + far * w], d[i + (far + 1) * w]);
    if (v < 0.45 * rule.dark) gone++;
    else if (beside < 0.4 * v && v < 1.9 * rule.dark) there++;
  }
  return { share: there / Math.max(1, there + gone), long: there * 3 };
}

/** A short stretch of something thin and level, `long` columns of it. */
type Bit = { x: number; y: number; dark: number; long: number };
/** Collects thin level marks in one strip: columns where ink starts and ends again within a few pixels, all at one height. */
function thinBits({ w, h, d }: MapF, x0: number, width: number, slope: (y: number) => number, least: number, off: number): Bit[] {
  const count = new Float32Array(h + 3), sum = new Float32Array(h + 3), mean = new Float32Array(h + 3), OFF = off * w, out: Bit[] = [];
  for (let u = 0; u < width; u += 2) for (let y = off + 1; y < h - off - 1; y++) {
    const i = y * w + x0 + u, v = d[i];
    if (v < least || v < d[i - w] || v <= d[i + w] || Math.max(d[i - OFF], d[i + OFF], d[i - OFF - w], d[i + OFF + w]) > 0.45 * v) continue;
    const at = Math.round(y - slope(y) * (u - width / 2));
    for (let k = -1; k <= 1; k++) if (at + k >= 0 && at + k < h) count[at + k]++, sum[at + k] += v, mean[at + k] += u;
  }
  for (let y = 1; y < h - 1; y++) {
    if (count[y] < 0.09 * width || count[y] < count[y - 1] || count[y] <= count[y + 1]) continue;
    const u = mean[y] / count[y];
    out.push({ x: x0 + u, y: y + slope(y) * (u - width / 2), dark: sum[y] / count[y], long: count[y] * 2 });
  }
  return out;
}

/**
 * Where writing sits on a printed line only bits of it can be seen. Printed lines come in even steps, so the missing ones
 * are looked for between the found ones and beyond them, and then follow the bits that are there.
 */
function hiddenRules(ink: MapF, rules: Rule[], bits: Bit[], xs: number[]): Rule[] {
  const h = ink.h, at = heightAt, mid = xs[xs.length >> 1], known = rules.filter((r) => r.at.length > 1).sort((a, b) => at(a, mid) - at(b, mid)), out: Rule[] = [];
  if (known.length < 3) return out;
  const steps = known.slice(1).map((r, i) => at(r, mid) - at(known[i], mid)), usual = (i: number) => {
    const near = steps.slice(Math.max(0, i - 4), i + 5).sort((a, b) => a - b);
    return near[(near.length - 1) >> 1];
  };
  const [dark, wide] = [known.map((r) => r.dark), known.map((r) => r.wide)].map((v) => v.sort((a, b) => a - b)[known.length >> 1]);
  const add = (guess: (x: number) => number, step: number): boolean => {
    // Of all bits near the guess, take the distance from it that most of their length agrees on.
    const near = bits.filter((b) => Math.abs(b.y - guess(b.x)) < 0.22 * step && b.dark < 2.2 * dark && b.dark > 0.4 * dark), length = (d: number) => near.reduce((sum, b) => sum + (Math.abs(b.y - guess(b.x) - d) < 2.5 ? b.long : 0), 0);
    const best = near.map((b) => b.y - guess(b.x)).reduce((m, d) => (length(d) > length(m) ? d : m), 0), seen = near.filter((b) => Math.abs(b.y - guess(b.x) - best) < 3.5);
    if (length(best) < 36) return false;
    const off = (x: number) => {
      let sum = 0, weight = 0;
      for (const b of seen) {
        const w = b.long / (1 + ((b.x - x) / 70) ** 2);
        sum += w * (b.y - guess(b.x)), weight += w;
      }
      return sum / weight;
    };
    const rule = { at: xs.map((x) => ({ x, y: guess(x) + off(x) })), dark, wide };
    if (visible(ink, rule).share < 0.5) return false;
    out.push(rule);
    return true;
  };
  steps.forEach((d, i) => {
    const step = usual(i), m = Math.round(d / step);
    if (m > 1 && m < 12 && Math.abs(d / step - m) < 0.3) for (let j = 1; j < m; j++) add((x) => at(known[i], x) + ((at(known[i + 1], x) - at(known[i], x)) * j) / m, step);
  });
  for (const way of [-1, 1]) {
    // Beyond the outermost line, one step at a time, each from the last one found.
    let from = way < 0 ? known[0] : known[known.length - 1], next = way < 0 ? known[1] : known[known.length - 2], m = 1;
    const step = usual(way < 0 ? 0 : steps.length - 1);
    if (step < 4) continue;
    m = Math.max(1, Math.round(Math.abs(at(next, mid) - at(from, mid)) / step));
    for (let j = 1, missed = 0; missed < 3; j++) {
      const a = from, b = next, guess = (x: number) => at(a, x) + ((at(a, x) - at(b, x)) * j) / m;
      // Each one has to lie well beyond the last. Steps that shrink from line to line would find the same line for ever.
      if (guess(mid) < -step || guess(mid) > h + step || way * (guess(mid) - at(a, mid)) < 0.5 * step * j) break;
      if (add(guess, step)) [from, next, m, j, missed] = [out[out.length - 1], a, j, 0, 0];
      else missed++;
    }
  }
  return out;
}

/** Swaps rows and columns, so that upright lines can be found by the same code. Goes block by block, which is kinder to memory. */
export function flip(m: MapF): MapF {
  const { w, h, d } = m, out = mapF(h, w), o = out.d, B = 32;
  for (let by = 0; by < h; by += B) for (let bx = 0; bx < w; bx += B) {
    const ey = Math.min(h, by + B), ex = Math.min(w, bx + B);
    for (let y = by; y < ey; y++) for (let x = bx, i = y * w + bx, j = bx * h + y; x < ex; x++, i++, j += h) o[j] = d[i];
  }
  return out;
}

/**
 * Divides the printed lines out of the ink. Ink on top of a line darkens the paper by both, one after the other, so
 * taking away the line's own share leaves the pen stroke whole where they cross. Changes `ink` in place.
 */
export function removeRules(ink: MapF, rules: Rule[], piece = 160): void {
  if (!rules.length) return;
  const { w, h, d } = ink, half = Math.max(4, Math.ceil(0.85 * percentile(rules.map((r) => r.wide), 0.5)) + 1), size = 2 * half + 1, values = new Float32Array(piece), usual = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0;
  const parts = rules.map(({ at, dark }) => {
    const reach = (at[1].x - at[0].x) * 1.6, from = Math.max(0, Math.round(at[0].x - reach)), to = Math.min(w, Math.round(at[at.length - 1].x + reach)), run = new Float32Array(to - from);
    for (let x = from, i = 1; x < to; x++) {
      while (i < at.length - 1 && at[i].x < x) i++;
      run[x - from] = at[i - 1].y + ((at[i].y - at[i - 1].y) * (x - at[i - 1].x)) / (at[i].x - at[i - 1].x);
    }
    // The line's own darkness across its width, piece by piece: the middle value again leaves the writing out.
    const count = Math.max(1, Math.round((to - from) / piece)), profile = (c: number, off: number) => {
      const x0 = from + Math.floor(((to - from) * c) / count), x1 = from + Math.floor(((to - from) * (c + 1)) / count), out = new Float32Array(size), step = Math.max(2, Math.ceil((x1 - x0) / 60));
      for (let k = -half; k <= half; k++) {
        let n = 0;
        for (let x = x0; x < x1; x += step) {
          const Y = run[x - from] + off + k, y0 = Math.floor(Y);
          if (y0 < 0 || y0 + 1 >= h) continue;
          const i = y0 * w + x, f = Y - y0, v = d[i];
          if (v !== 0) values[n++] = v * (1 - f) + d[i + w] * f;
        }
        if (n) {
          middle(values, n);
          out[k + half] = values[Math.floor(n * 0.45)];
        }
      }
      return out;
    };
    const shift = Array.from({ length: count }, (_, c) => {
      const first = profile(c, 0), sum = first.reduce((s, v) => s + v * v, 0);
      // Much darker than the line should be: that is writing, which says nothing about where the line is.
      return sum > 1e-6 && Math.max(...first) < 1.8 * dark ? first.reduce((s, v, i) => s + v * v * (i - half), 0) / sum : NaN;
    });
    const known = usual(shift.filter((v) => !Number.isNaN(v))), sure = shift.map((v) => (Number.isNaN(v) ? known : v));
    return { from, to, run, count, dark, shift: sure, shapes: sure.map((off, c) => profile(c, off)), clean: shift.map((v) => !Number.isNaN(v)) };
  });
  // What a line looks like where nothing is written on it. It cannot be much darker anywhere else.
  const all = parts.flatMap((p) => p.shapes.filter((_, c) => p.clean[c])), look = Float32Array.from({ length: size }, (_, k) => usual(all.map((v) => v[k])));
  for (const { from, to, run, count, dark, shapes, shift } of parts) {
    for (const v of shapes) for (let k = 0; k < size; k++) v[k] = Math.min(v[k], 1.35 * look[k] + 0.012);
    for (let x = from; x < to; x++) {
      const c = Math.min(count - 1, Math.max(0, ((x - from) / (to - from)) * count - 0.5)), a = Math.floor(c), b = Math.min(count - 1, a + 1), f = c - a, A = shapes[a], B = shapes[b], y = run[x - from] + shift[a] * (1 - f) + shift[b] * f;
      for (let Y = Math.max(0, Math.ceil(y - half)), end = Math.min(h - 1, Math.floor(y + half)); Y <= end; Y++) {
        const k = Y - y + half, k0 = Math.min(size - 2, Math.floor(k)), g = k - k0, i = Y * w + x;
        const line = (A[k0] * (1 - g) + A[k0 + 1] * g) * (1 - f) + (B[k0] * (1 - g) + B[k0 + 1] * g) * f;
        if (line > 0.004 && d[i] !== 0) d[i] = Math.max(1e-6, 1 - (1 - d[i]) / (1 - Math.min(0.85, line)));
      }
      // Where only the line was, whatever is left of it goes too.
      const m = Math.round(y), far = half + 3;
      if (m < far + 1 || m > h - far - 2) continue;
      let rest = 0;
      for (let k = -half; k <= half; k++) rest = Math.max(rest, d[(m + k) * w + x]);
      if (rest < 0.8 * dark && Math.max(d[(m - far) * w + x], d[(m + far) * w + x], d[(m - far - 1) * w + x], d[(m + far + 1) * w + x]) < 0.35 * dark) for (let k = -half; k <= half; k++) if (d[(m + k) * w + x] !== 0) d[(m + k) * w + x] = 1e-6;
    }
  }
}

/** Connected areas of a yes/no picture, diagonal neighbours included. Label 0 is empty. */
export type Blob = { id: number; size: number; x0: number; y0: number; x1: number; y1: number };
export function blobs(on: Map8): { label: Int32Array; list: Blob[] } {
  const { w, h, d } = on, label = new Int32Array(w * h), list: Blob[] = [], stack: number[] = [];
  for (let start = 0; start < d.length; start++) {
    if (!d[start] || label[start]) continue;
    const b: Blob = { id: list.length + 1, size: 0, x0: w, y0: h, x1: 0, y1: 0 };
    label[start] = b.id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!, x = i % w, y = (i / w) | 0;
      b.size++;
      if (x < b.x0) b.x0 = x;
      if (x > b.x1) b.x1 = x;
      if (y < b.y0) b.y0 = y;
      if (y > b.y1) b.y1 = y;
      for (let v = Math.max(0, y - 1); v <= Math.min(h - 1, y + 1); v++) for (let u = Math.max(0, x - 1); u <= Math.min(w - 1, x + 1); u++) {
        const j = v * w + u;
        if (d[j] && !label[j]) {
          label[j] = b.id;
          stack.push(j);
        }
      }
    }
    list.push(b);
  }
  return { label, list };
}

/**
 * Pencils and dry pens leave broken strokes. Where two separate pieces nearly touch and faint ink can still be seen
 * between them, the gap is filled. Changes `on`.
 */
export function bridge(on: Map8, ink: MapF, edge: (i: number) => number, pen: number) {
  const { w, h, d } = on, { label } = blobs(on), reach = Math.max(3, Math.round(0.8 * pen)), found: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!d[i]) continue;
    for (const [u, v] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      let X = x + u, Y = y + v, n = 0;
      if (X < 0 || X >= w || Y >= h || d[Y * w + X]) continue;
      while (n < reach && X >= 0 && X < w && Y < h) {
        const j = Y * w + X;
        if (d[j] || ink.d[j] < 0.45 * edge(j)) break;
        X += u, Y += v, n++;
      }
      if (n && X >= 0 && X < w && Y < h && d[Y * w + X] && label[Y * w + X] !== label[i]) for (let k = 1; k <= n; k++) found.push((y + v * k) * w + x + u * k);
    }
  }
  for (const i of found) d[i] = 1;
}
