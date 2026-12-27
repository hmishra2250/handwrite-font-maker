import type { Ink } from "../types";

/** Remembers recent results by key, so that moving one slider redoes only what that slider touches. */
export function memo<T>(limit: number): (key: string, make: () => T) => T {
  const kept = new Map<string, T>();
  return (key, make) => {
    const value = kept.has(key) ? kept.get(key)! : make();
    kept.delete(key);
    kept.set(key, value);
    if (kept.size > limit) kept.delete(kept.keys().next().value!);
    return value;
  };
}

let count = 0;
const names = memo<string>(20000);
/** A short stand-in for a long key, so that keys made of other keys do not grow. */
export const short = (key: string): string => names(key, () => `#${count++}`);

const marks = new WeakMap<Ink, string>();
/** A key for some ink. Copies of the same ink get the same one, because letters may be sent to the worker again and again. */
export function fingerprint(ink: Ink): string {
  let mark = marks.get(ink);
  if (mark) return mark;
  let a = 0, b = 0, n = 0;
  for (const ring of ink) for (const [x, y] of ring) {
    n++;
    a += x * (n * 7 + 3);
    b += y * (n * 5 + 1);
  }
  marks.set(ink, (mark = short(`${ink.map((r) => r.length)} ${a} ${b}`)));
  return mark;
}
