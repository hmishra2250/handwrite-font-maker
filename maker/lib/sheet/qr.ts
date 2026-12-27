import { protect } from "./code";

/** For each size of code, from 21 dots across in steps of 4: how many parts the bytes are dealt into, and the bytes and spare bytes of a part. */
const SIZES = [[1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]] as const;
/** The eight patterns that may be laid over a code, so that it holds no large plain areas. */
const MASKS: ((x: number, y: number) => number)[] = [
  (x, y) => (x + y) % 2, (_, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];

/**
 * A QR code (ISO/IEC 18004) for a short text such as an address, at most 106 bytes: rows of dots, 1 for dark. About a
 * seventh of it may be covered or dirty. The plain edge around it, four dots wide, is up to the caller.
 */
export function qrCode(text: string): number[][] {
  const bytes = [...new TextEncoder().encode(text)], v = SIZES.findIndex(([parts, size]) => bytes.length + 2 <= parts * size);
  if (v < 0) throw new Error("Too long for this QR code");
  const [parts, size, spare] = SIZES[v], n = 21 + 4 * v;
  // Four bits say that bytes follow, eight say how many. The rest is filled up with two bytes in turn.
  const bits = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0], data = Array.from({ length: parts * size }, (_, i) => (i < bytes.length + 2 ? (bits[2 * i] << 4) | bits[2 * i + 1] : (i - bytes.length) % 2 ? 0x11 : 0xec));
  const all = Array.from({ length: parts }, (_, p) => protect(data.slice(p * size, (p + 1) * size), spare)), stream = Array.from({ length: size + spare }, (_, i) => all.map((part) => part[i])).flat();

  /** The fixed dots; -1 where the text goes. */
  const fixed = Array.from({ length: n }, () => Array<number>(n).fill(-1)), set = (x: number, y: number, dark: boolean | number) => void (fixed[y]?.[x] !== undefined && (fixed[y][x] = Number(dark)));
  for (let i = 0; i < n; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }
  const square = (cx: number, cy: number, reach: number, plain: number[]) => {
    for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) set(cx + x, cy + y, !plain.includes(Math.max(Math.abs(x), Math.abs(y))));
  };
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4]]) square(x, y, 4, [2, 4]);
  if (v) square(n - 7, n - 7, 2, [1]);
  /** Which mask it is, twice, with spare bits of its own. */
  const note = (mask: number) => {
    let rest = mask;
    for (let i = 0; i < 10; i++) rest = (rest << 1) ^ ((rest >> 9) * 0x537);
    const word = ((mask << 10) | rest) ^ 0x5412, bit = (i: number) => (word >> i) & 1;
    for (let i = 0; i < 15; i++) {
      const [x, y, x2, y2] = i < 8 ? [8, i < 6 ? i : i + 1, n - 1 - i, 8] : [i === 8 ? 7 : 14 - i, 8, 8, n - 15 + i];
      set(x, y, bit(i));
      set(x2, y2, bit(i));
    }
    set(8, n - 8, 1);
  };
  note(0);
  // The text runs up and down in columns two dots wide, from the right, around everything fixed.
  const way: [x: number, y: number][] = [];
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let i = 0; i < n; i++) for (const x of [right, right - 1]) { const y = up ? n - 1 - i : i; if (fixed[y][x] < 0) way.push([x, y]); }
  }
  const tries = MASKS.map((mask, m) => {
    note(m);
    const dots = fixed.map((row) => row.slice());
    way.forEach(([x, y], i) => (dots[y][x] = (((stream[i >> 3] ?? 0) >> (7 - (i & 7))) & 1) ^ Number(mask(x, y) === 0)));
    return dots;
  });
  return tries.reduce((a, b) => (faults(b) < faults(a) ? b : a));
}

/** How hard a code is to read, counted as the standard says: long runs, plain squares, false corner marks, too dark or too light. */
function faults(dots: number[][]): number {
  const n = dots.length, lines = [...dots, ...dots.map((_, x) => dots.map((row) => row[x]))].map((l) => l.join(""));
  let sum = Math.floor(Math.abs(dots.flat().filter(Boolean).length / (n * n) - 0.5) * 20) * 10;
  for (const l of lines) {
    for (const run of l.match(/0{5,}|1{5,}/g) ?? []) sum += run.length - 2;
    sum += 40 * (l.match(/(?=10111010000|00001011101)/g)?.length ?? 0);
  }
  for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) if (dots[y][x] === dots[y - 1][x] && dots[y][x] === dots[y][x - 1] && dots[y][x] === dots[y - 1][x - 1]) sum += 3;
  return sum;
}
