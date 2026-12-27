import { FAST } from "./fast";

/**
 * The small networks of the photo reader as they lie in their files (made by tools/photo/train.py and cut.py): four bytes
 * with the length of the plan, the plan as JSON, then for every layer one scale and one bias per output and the weights as
 * whole numbers from -127 to 127.
 */
const KINDS = ["conv", "deep", "wide", "sum", "size", "mix", "last", "known", "tell"] as const;
export type Layer = {
  kind: (typeof KINDS)[number] | "names"; out: number; each: number; at: number;
  side?: number; step?: number; pad?: number; add?: boolean;
  /** Put the answer aside under this number, or grow it to twice the size and add what was put aside. */
  keep?: number; grow?: number;
};
/** With its weights, one row per input, so that a zero input skips its whole row. */
export type Ready = Layer & { w: Float32Array; bias: Float32Array };

export function unpack<T>(file: ArrayBuffer): T & { layers: Ready[] } {
  const head = new DataView(file).getUint32(0, true), { plan, ...more } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, head))) as T & { plan: Layer[] };
  const base = 4 + head, layers = plan.map((p) => {
    const scale = new Float32Array(file.slice(base + p.at, base + p.at + p.out * 4)), bias = new Float32Array(file.slice(base + p.at + p.out * 4, base + p.at + p.out * 8));
    const q = new Int8Array(file, base + p.at + p.out * 8, p.out * p.each), w = new Float32Array(q.length);
    for (let o = 0; o < p.out; o++) for (let i = 0; i < p.each; i++) w[i * p.out + o] = q[o * p.each + i] * scale[o];
    return { ...p, w, bias };
  });
  return { ...(more as unknown as T), layers };
}

/** pictures: n × side × side × 2 numbers, more: what else is known about each. Gives rows of answers, `wide` numbers apart. */
export type Quick = { some(pictures: Float32Array, more: Float32Array, n: number): Float32Array; wide: number };
/**
 * A network as WebAssembly (tools/photo/fast.c), about ten times faster than plain code. Null where the browser cannot add
 * four numbers at once. `more` is how many other numbers there are for each picture, `batch` the most pictures at a time.
 */
export function quick(layers: Ready[], side: number, more: number, batch: number): Quick | null {
  try {
    const round = (n: number) => (n + 3) & ~3, table: number[] = [], parts: [number, Float32Array][] = [], cells = side * side * 2, first = side;
    let end = 1024 + layers.length * 36, c = 2, room = 16;
    const take = (n: number) => (end = (end + 15) & ~15, (end += n * 4) - n * 4);
    for (const l of layers) {
      const out = round(l.out), w = new Float32Array(l.each * out), bias = new Float32Array(out);
      for (let i = 0; i < l.each; i++) w.set(l.w.subarray(i * l.out, (i + 1) * l.out), i * out);
      bias.set(l.bias);
      const a = take(w.length), b = take(bias.length);
      parts.push([a, w], [b, bias]);
      table.push(KINDS.indexOf(l.kind as (typeof KINDS)[number]), out, l.each, l.step ?? 1, l.add ? 1 : 0, l.keep ?? 0, l.grow ?? 0, a, b);
      // As much room as fast.c takes for this layer.
      const next = l.step ? Math.floor((side - 1) / l.step) + 1 : l.kind === "sum" ? 1 : side, about = l.kind === "known" || l.kind === "tell";
      room += 2 * Math.max(l.each, c) + 32 + batch * (about ? out + next * next * c : next * next * (out + (l.kind === "conv" ? l.each : l.kind === "size" ? c + out : 0))) + (l.kind === "deep" ? (side + 2) ** 2 * c : 0);
      side = next;
      if (!about) c = l.kind === "size" ? c + out : out;
      if (l.grow) (side *= 2), (room += batch * side * side * c + 4);
    }
    const pictures = take(batch * cells), known = take(batch * more), free = take(room), memory = new WebAssembly.Memory({ initial: Math.ceil(end / 65536) + 1 });
    const { read } = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(FAST), (s) => s.charCodeAt(0))), { env: { memory } }).exports as { read(...a: number[]): number }, all = new Float32Array(memory.buffer);
    new Int32Array(memory.buffer, 1024, table.length).set(table);
    for (const [at, x] of parts) all.set(x, at / 4);
    const answers = side * side * c;
    return {
      wide: answers,
      some(x, m, n) {
        all.set(x, pictures / 4), all.set(m, known / 4);
        const at = read(1024, layers.length, pictures, first, known, n, free) / 4;
        return all.subarray(at, at + n * answers);
      },
    };
  } catch {
    return null;
  }
}
