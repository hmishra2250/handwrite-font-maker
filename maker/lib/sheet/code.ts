import type { SheetSet } from "./layout";

/**
 * The printed code by which a sheet says what it is. One byte is one column of eight dots. The head, always 11 columns,
 * holds the set and the page; a sheet with the visitor's own characters has a second part that spells them out. Both
 * carry a check value and spare bytes (Reed-Solomon), so a smudge or a finger does not matter.
 */
export type Head = { set: SheetSet; page: number; pages: number; /** Bytes of the second part. */ size: number };
const SETS: SheetSet[] = ["basic", "western", "custom"], VERSION = 1;
export const HEAD_COLUMNS = 11, TEXT_COLUMNS = 138;
const HEAD_SPARE = 6, spareFor = (size: number) => 8 + 2 * Math.ceil(size / 10);
/** Columns taken by a second part of `size` bytes. */
export const textColumns = (size: number) => (size ? size + 2 + spareFor(size) : 0);

export function headColumns({ set, page, pages, size }: Head): number[] {
  const bytes = [(VERSION << 4) | SETS.indexOf(set), ((page - 1) << 4) | (pages - 1), size];
  return shuffle(protect([...bytes, ...check(bytes)], HEAD_SPARE));
}
export function readHead(columns: number[]): Head | null {
  const bytes = repair(shuffle(columns), HEAD_SPARE), data = bytes && checked(bytes);
  if (!data || data[0] >> 4 !== VERSION || !SETS[data[0] & 15]) return null;
  return { set: SETS[data[0] & 15], page: (data[1] >> 4) + 1, pages: (data[1] & 15) + 1, size: data[2] };
}

/** Characters as steps from one to the next, which takes one byte each for most alphabets and never more than three. */
export function packChars(chars: string[]): number[] {
  let last = 0x40;
  return chars.flatMap((c) => {
    const code = c.codePointAt(0)!, step = code - last, v = step < 0 ? -2 * step - 1 : 2 * step, out = [];
    last = code;
    for (let rest = v; ; rest >>= 7) {
      out.push((rest & 127) | (rest > 127 ? 128 : 0));
      if (rest < 128) return out;
    }
  });
}
export function unpackChars(bytes: number[]): string[] {
  const out: string[] = [];
  for (let i = 0, last = 0x40; i < bytes.length; ) {
    let v = 0;
    for (let shift = 0; ; shift += 7) {
      v |= (bytes[i] & 127) << shift;
      if (!(bytes[i++] & 128)) break;
    }
    last += v & 1 ? -(v + 1) / 2 : v / 2;
    out.push(String.fromCodePoint(last));
  }
  return out;
}
export const charColumns = (bytes: number[]) => shuffle(protect([...bytes, ...check(bytes)], spareFor(bytes.length)));
export function readChars(columns: number[], size: number): string[] | null {
  const bytes = repair(shuffle(columns), spareFor(size)), data = bytes && checked(bytes);
  return data && unpackChars(data);
}

/** Mixes dark and light evenly, whatever the content. Doing it twice gives the original back. */
function shuffle(bytes: number[]): number[] {
  let seed = 0x5a;
  return bytes.map((b) => {
    seed = (seed * 109 + 89) & 1023;
    return b ^ (seed >> 2);
  });
}

/** CRC-16 (CCITT) as two bytes. */
function check(bytes: number[]): [number, number] {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return [crc >> 8, crc & 255];
}
function checked(bytes: number[]): number[] | null {
  const data = bytes.slice(0, -2), [a, b] = check(data);
  return a === bytes[bytes.length - 2] && b === bytes[bytes.length - 1] ? data : null;
}

/** Reed-Solomon codes over bytes, as in QR codes: any `spare / 2` wrong bytes can be put right. */
const POWER = new Uint8Array(510), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++, x = (x << 1) ^ (x & 128 ? 0x11d : 0)) {
  POWER[i] = POWER[i + 255] = x;
  LOG[x] = i;
}
const times = (a: number, b: number) => (a && b ? POWER[LOG[a] + LOG[b]] : 0), over = (a: number, b: number) => (a ? POWER[LOG[a] + 255 - LOG[b]] : 0);
/** Value of a polynomial, lowest power first. */
const at = (poly: number[], x: number) => poly.reduceRight((s, c) => times(s, x) ^ c, 0);

export function protect(data: number[], spare: number): number[] {
  let make = [1];
  for (let i = 0; i < spare; i++) make = [...make, 0].map((c, k) => c ^ times(make[k - 1] ?? 0, POWER[i]));
  const rest = [...data, ...Array<number>(spare).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const f = rest[i];
    make.forEach((c, k) => (rest[i + k] ^= times(c, f)));
  }
  return [...data, ...rest.slice(data.length)];
}

export function repair(received: number[], spare: number): number[] | null {
  const n = received.length, bytes = received.slice(), signs = (b: number[]) => Array.from({ length: spare }, (_, i) => b.reduce((s, c) => times(s, POWER[i]) ^ c, 0));
  const found = signs(bytes);
  if (found.some(Boolean)) {
    // Berlekamp-Massey: the shortest polynomial that explains the signs; its roots tell where the wrong bytes are.
    let where = [1], before = [1], length = 0, gap = 1, last = 1;
    for (let i = 0; i < spare; i++) {
      let miss = 0;
      for (let k = 0; k <= length; k++) miss ^= times(where[k] ?? 0, found[i - k]);
      if (!miss) {
        gap++;
        continue;
      }
      const f = over(miss, last), next = Array.from({ length: Math.max(where.length, before.length + gap) }, (_, k) => (where[k] ?? 0) ^ times(f, before[k - gap] ?? 0));
      if (2 * length <= i) {
        before = where;
        length = i + 1 - length;
        last = miss;
        gap = 1;
      } else gap++;
      where = next;
    }
    // Forney: how much each of them is off.
    const size = Array.from({ length: spare }, (_, i) => where.reduce((s, c, k) => s ^ (k <= i ? times(c, found[i - k]) : 0), 0)), slope = where.map((_, k) => (k % 2 ? 0 : (where[k + 1] ?? 0)));
    let wrong = 0;
    for (let i = 0; i < n; i++) {
      const p = (n - 1 - i) % 255, back = POWER[(255 - p) % 255];
      if (at(where, back)) continue;
      wrong++;
      bytes[i] ^= times(POWER[p], over(at(size, back), at(slope, back) || 1));
    }
    if (wrong !== length || 2 * length > spare || signs(bytes).some(Boolean)) return null;
  }
  return bytes.slice(0, n - spare);
}
