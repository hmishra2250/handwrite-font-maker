/** Writes numbers the way font files store them: whole, and highest byte first. */
export class Bytes {
  private data = new Uint8Array(256);
  length = 0;

  /** Makes room for `n` more bytes, all zero, and says where they start. */
  private room(n: number): number {
    const at = this.length;
    this.length += n;
    if (this.length > this.data.length) {
      const bigger = new Uint8Array(Math.max(this.length, this.data.length * 2));
      bigger.set(this.data);
      this.data = bigger;
    }
    return at;
  }
  u8(...values: number[]): this {
    let at = this.room(values.length);
    for (const v of values) this.data[at++] = v;
    return this;
  }
  /** 16 bits, signed or not. */
  u16(...values: number[]): this {
    let at = this.room(2 * values.length);
    for (const v of values) {
      this.data[at++] = v >> 8;
      this.data[at++] = v;
    }
    return this;
  }
  u32(...values: number[]): this {
    for (const v of values) this.u16(v >>> 16, v & 0xffff);
    return this;
  }
  add(bytes: Uint8Array): this {
    const at = this.room(bytes.length);
    this.data.set(bytes, at);
    return this;
  }
  /** Fills up with zeros to a multiple of `n`. */
  pad(n: number): this {
    this.room((n - (this.length % n)) % n);
    return this;
  }
  done(): Uint8Array<ArrayBuffer> {
    return this.data.slice(0, this.length);
  }
}
export const ascii = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

/**
 * A table that points to other tables, as the layout tables do. Each entry is a 16-bit number, or another block, which
 * is written as its distance from the start of this one. `far` gives a 32-bit distance: a short one only reaches 64 KB.
 */
export type Block = (number | Block | { far: Block })[];
/** A four-letter tag as two entries of a block. */
export const tag = (t: string): [number, number] => [(t.charCodeAt(0) << 8) | t.charCodeAt(1), (t.charCodeAt(2) << 8) | t.charCodeAt(3)];

/** Lays out a block and everything it points to. Equal blocks are written once. */
export function pack(root: Block): Uint8Array<ArrayBuffer> {
  // Every far target starts a group of its own, written in one piece so that the short distances inside stay short.
  const groups = new Map<Block, number>([[root, 0]]), out: { at: number; entries: (number | { far: Block })[] }[] = [];
  let end = 0;
  for (const [group] of groups) {
    const found: Block[] = [], ids = new Map<Block, number>(), same = new Map<string, number>();
    const visit = (block: Block): number => {
      let id = ids.get(block);
      if (id !== undefined) return id;
      const key = block.map((e) => {
        if (typeof e === "number") return e;
        if (Array.isArray(e)) return `>${visit(e)}`;
        if (!groups.has(e.far)) groups.set(e.far, 0);
        return `>>${[...groups.keys()].indexOf(e.far)}`;
      }).join();
      id = same.get(key) ?? found.push(block) - 1;
      same.set(key, id);
      ids.set(block, id);
      return id;
    };
    visit(group);
    groups.set(group, end);
    // Blocks were found after the ones they point to. Written the other way round, every link points forwards.
    const starts: number[] = [];
    for (let i = found.length - 1; i >= 0; i--) {
      starts[i] = end;
      end += found[i].reduce<number>((n, e) => n + (typeof e === "number" || Array.isArray(e) ? 2 : 4), 0);
    }
    for (let i = found.length - 1; i >= 0; i--) out.push({
      at: starts[i],
      entries: found[i].map((e) => {
        if (!Array.isArray(e)) return e;
        const distance = starts[ids.get(e)!] - starts[i];
        if (distance > 0xffff) throw new Error("This font has too many letters or pairs for one table.");
        return distance;
      }),
    });
  }
  const bytes = new Bytes();
  for (const { at, entries } of out) for (const e of entries) {
    if (typeof e === "number") bytes.u16(e);
    else bytes.u32(groups.get(e.far)! - at);
  }
  return bytes.done();
}
