import { quick, unpack, type Ready } from "./net";
import { CELLS, CROP, MEASURES } from "./pieces";

/**
 * The letter reader: a small network that says how likely each character is for a little picture of writing. It runs on
 * the visitor's device; the weights are one small file (made by tools/photo/train.py).
 */
export type Reader = {
  /** Number of answers per picture: every character in CLASSES, then "not one whole letter". */
  answers: number;
  /** pictures: n × CELLS from 0 to 1, measures: n × MEASURES, both from `crop`. Gives n × answers chances that add up to 1. */
  read(pictures: Float32Array, measures: Float32Array, n: number): Float32Array;
};

/** The same reader, which counts how many pictures it was shown: a measure of the time a photo takes that is the same on every device. */
export type Counted = Reader & { shown: number };
export const counted = (r: Reader): Counted => ("shown" in r ? (r as Counted) : { answers: r.answers, shown: 0, read(pictures, measures, n) { this.shown += n; return r.read(pictures, measures, n); } });

/**
 * The readers in public/ that the app asks together. The first learned from 40 people on a tablet, the wider second one
 * from these, 33 who wrote joined up and 153 with pen on paper. On 56 real photos the pair was right 28 times where the
 * first alone was not, and 9 times it was the other way round.
 */
export const READERS = ["reader.bin", "reader2.bin"];

/** Pictures that go through the network together. */
const BATCH = 32;

/** `plain` leaves out the fast way, to compare the two. */
export function makeReader(file: ArrayBuffer, plain = false): Reader {
  const { answers, layers } = unpack<{ answers: number }>(file);

  /** rows × in times in × out, plus bias; below zero becomes zero when asked. Four inputs are added at a time, zeros are skipped. */
  const matrix = (x: Float32Array, rows: number, l: Ready, cut: boolean): Float32Array => {
    const { each: a, out: b, w, bias } = l, y = new Float32Array(rows * b), at = new Int32Array(a), val = new Float32Array(a);
    for (let r = 0; r < rows; r++) {
      const to = r * b, from = r * a;
      let n = 0;
      for (let i = 0; i < a; i++) {
        const v = x[from + i];
        if (v !== 0) {
          at[n] = i * b;
          val[n++] = v;
        }
      }
      for (let o = 0; o < b; o++) y[to + o] = bias[o];
      let i = 0;
      for (; i + 3 < n; i += 4) {
        const p = at[i], q = at[i + 1], s = at[i + 2], t = at[i + 3], vp = val[i], vq = val[i + 1], vs = val[i + 2], vt = val[i + 3];
        for (let o = 0; o < b; o++) y[to + o] += vp * w[p + o] + vq * w[q + o] + vs * w[s + o] + vt * w[t + o];
      }
      for (; i < n; i++) for (let o = 0, p = at[i], v = val[i]; o < b; o++) y[to + o] += v * w[p + o];
      if (cut) for (let o = 0; o < b; o++) if (y[to + o] < 0) y[to + o] = 0;
    }
    return y;
  };
  /** The first layer: every output looks at a small patch of all inputs. x is n × side × side × inputs. */
  const patch = (x: Float32Array, n: number, side: number, inputs: number, l: Ready): { y: Float32Array; side: number } => {
    const { step, pad } = l as Ready & { step: number; pad: number }, f = l.side!, next = Math.floor((side + 2 * pad - f) / step) + 1, wide = f * f * inputs, flat = new Float32Array(n * next * next * wide);
    for (let m = 0; m < n; m++) for (let r = 0; r < next; r++) for (let s = 0; s < next; s++) for (let u = 0; u < f; u++) for (let v = 0; v < f; v++) {
      const R = r * step + u - pad, S = s * step + v - pad;
      if (R < 0 || S < 0 || R >= side || S >= side) continue;
      for (let c = 0; c < inputs; c++) flat[((m * next + r) * next + s) * wide + (u * f + v) * inputs + c] = x[((m * side + R) * side + S) * inputs + c];
    }
    return { y: matrix(flat, n * next * next, l, true), side: next };
  };
  /** One small filter for each channel. */
  const filter = (x: Float32Array, n: number, side: number, c: number, l: Ready): { y: Float32Array; side: number } => {
    const { w, bias } = l, f = l.side!, step = l.step!, pad = l.pad!, next = Math.floor((side + 2 * pad - f) / step) + 1, y = new Float32Array(n * next * next * c);
    for (let m = 0; m < n; m++) for (let r = 0; r < next; r++) for (let s = 0; s < next; s++) {
      const at = ((m * next + r) * next + s) * c;
      for (let o = 0; o < c; o++) y[at + o] = bias[o];
      for (let u = 0; u < f; u++) {
        const R = r * step + u - pad;
        if (R < 0 || R >= side) continue;
        for (let v = 0; v < f; v++) {
          const S = s * step + v - pad;
          if (S < 0 || S >= side) continue;
          const from = ((m * side + R) * side + S) * c, k = (u * f + v) * c;
          for (let o = 0; o < c; o++) y[at + o] += x[from + o] * w[k + o];
        }
      }
      for (let o = 0; o < c; o++) if (y[at + o] < 0) y[at + o] = 0;
    }
    return { y, side: next };
  };

  const some = (pictures: Float32Array, measures: Float32Array, n: number): Float32Array => {
    let x = pictures, side = CROP, channels = 2;
    for (const l of layers) {
      if (l.kind === "conv" || l.kind === "deep") {
        ({ y: x, side } = (l.kind === "conv" ? patch : filter)(x, n, side, channels, l));
        channels = l.out;
      } else if (l.kind === "wide") {
        x = matrix(x, n * side * side, l, true);
        if (l.add) for (let i = 0; i < x.length; i++) x[i] += before![i];
        channels = l.out;
      } else if (l.kind === "sum") {
        const y = new Float32Array(n * channels), cells = side * side;
        for (let m = 0; m < n; m++) for (let o = 0; o < channels; o++) {
          let s = l.bias[o];
          for (let k = 0; k < cells; k++) s += x[(m * cells + k) * channels + o] * l.w[k * channels + o];
          y[m * channels + o] = s;
        }
        x = y;
      } else if (l.kind === "size") {
        const size = matrix(measures, n, l, true), wide = channels + l.out, y = new Float32Array(n * wide);
        for (let m = 0; m < n; m++) {
          y.set(x.subarray(m * channels, (m + 1) * channels), m * wide);
          y.set(size.subarray(m * l.out, (m + 1) * l.out), m * wide + channels);
        }
        x = y;
        channels = wide;
      } else {
        x = matrix(x, n, l, l.kind === "mix");
        channels = l.out;
      }
      // A step with `add` adds what went into the step before it.
      if (l.kind !== "deep") before = x;
    }
    return x;
  };
  let before: Float32Array | null = null;
  const fast = plain ? null : quick(layers, CROP, MEASURES, BATCH), go = fast?.some ?? some, wide = fast?.wide ?? answers;
  return {
    answers,
    read(pictures, measures, n) {
      const out = new Float32Array(n * answers);
      for (let i = 0; i < n; i += BATCH) {
        const m = Math.min(BATCH, n - i), y = go(pictures.subarray(i * CELLS, (i + m) * CELLS), measures.subarray(i * MEASURES, (i + m) * MEASURES), m);
        for (let k = 0; k < m; k++) {
          const row = out.subarray((i + k) * answers, (i + k + 1) * answers);
          row.set(y.subarray(k * wide, k * wide + answers));
          let top = -Infinity, sum = 0;
          for (const v of row) if (v > top) top = v;
          for (let j = 0; j < answers; j++) sum += row[j] = Math.exp(row[j] - top);
          for (let j = 0; j < answers; j++) row[j] /= sum;
        }
      }
      return out;
    },
  };
}

/** Several readers as one: their chances are averaged, and where one is sure and wrong the others often are not. */
export const together = (all: Reader[]): Reader => (all.length < 2 ? all[0] : {
  answers: all[0].answers,
  read(pictures, measures, n) {
    const out = new Float32Array(n * all[0].answers);
    for (const r of all) r.read(pictures, measures, n).forEach((v, i) => (out[i] += v / all.length));
    return out;
  },
});
