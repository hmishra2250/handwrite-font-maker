import type { Cloud, Stretch } from "./stretch";

/**
 * One way of writing a character, for example a 7 with or without a bar: the average of the people who write it that
 * way, as points along the path of the pen. Their own size, width and lean are taken out. It stands where the
 * character stands on a line, with small letters about 410 high and the middle of its width at x = 0.
 */
export type Way = {
  at: Cloud;
  /** Which stroke each point belongs to. */
  stroke: Uint8Array;
  /** How many of the writings of this character are written this way, 0 to 1. */
  share: number;
  /** Has the bar through z, Z and 7, or the loop below g, j and y: see habits.ts. */
  habit: boolean;
};

/** How much one number of `Stretch` differs, as variances. A guess about a letter nobody has seen rests on this. */
export type Spread = {
  /** Between people, for each pair of zones: do wide small letters go with wide capitals? */
  zones: number[][];
  /** Between the letters of one person in one zone, and the part of this that two letters of the same shape share (c and C). */
  letter: number;
  twin: number;
  /** Between two writings of one letter by one person. */
  repeat: number;
};
export type Styles = {
  /** By character, the way to use when nothing speaks for another one first. */
  ways: Map<string, Way[]>;
  /** By character, how close suggestions came to what people really wrote: 1 is as close as their own second try, a stranger's letter has about 0.55. */
  close: Map<string, number>;
  spread: Record<keyof Stretch, Spread>;
  /**
   * What measuring finds for the usual person. It is a little below 1, as the centre line of ink stops short of the ends
   * of the strokes and two letters never match exactly.
   */
  usual: { wide: number; high: number };
};

export const PARTS = ["wide", "lean", "rise", "high"] as const;
/** Characters that one person sizes alike. Marks are the last zone. */
export const ZONES = ["acemnorsuvwxz", "bdfhkltgijpqy", "ABCDEFGHIJKLMNOPQRSTUVWXYZ", "0123456789"];
export const zoneOf = (ch: string) => {
  const zone = ZONES.findIndex((z) => z.includes(ch));
  return zone < 0 ? ZONES.length : zone;
};

/** Opens public/styles.bin, made by tools/suggest/build.ts. */
export function loadStyles(bytes: ArrayBuffer): Styles {
  const view = new DataView(bytes);
  let at = 0;
  const byte = () => view.getUint8(at++), word = () => view.getInt16((at += 2) - 2, true), float = () => view.getFloat32((at += 4) - 4, true);
  const list = <T>(n: number, read: () => T): T[] => Array.from({ length: n }, read), zones = ZONES.length + 1;
  const spread = Object.fromEntries(PARTS.map((part) => [part, { zones: list(zones, () => list(zones, float)), letter: float(), twin: float(), repeat: float() }])) as Styles["spread"];
  const usual = { wide: float(), high: float() }, ways: Styles["ways"] = new Map(), close: Styles["close"] = new Map();
  while (at < bytes.byteLength) {
    const ch = String.fromCodePoint(word());
    close.set(ch, byte() / 255);
    ways.set(ch, list(byte(), () => {
      const share = byte() / 255, habit = byte() > 0, stroke = Uint8Array.from(list(byte(), byte).flatMap((points, k) => Array<number>(points).fill(k)));
      return { share, habit, stroke, at: Float64Array.from(list(stroke.length * 2, word)) };
    }));
  }
  return { ways, close, spread, usual };
}
