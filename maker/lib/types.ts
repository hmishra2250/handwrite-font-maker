/**
 * The contract every part of the app shares. Change it only in agreement with the other parts.
 *
 * Once a letter has left the photo, everything is in font units: 1000 to the em, y upwards, baseline at y = 0.
 */
export const UPM = 1000;

/**
 * Where a person's writing is scaled to. One factor per person, chosen so that capitals and tall letters reach about
 * `cap` and small letters about `xHeight`; the person's own proportions are kept, so either can differ from this.
 */
export const LINES = { cap: 700, xHeight: 440, baseline: 0, descender: -220 } as const;

export type Vec = [x: number, y: number];
/** A closed polygon. The last point joins back to the first and does not repeat it. */
export type Ring = Vec[];
/**
 * An area of ink. Outer edges run anticlockwise and holes clockwise (seen with y up), and rings never cross, so
 * non-zero and even-odd filling give the same picture. Points are close enough together (about 6 units on curves)
 * that corners cannot be seen. The leftmost ink is at x = 0.
 */
export type Ink = Ring[];
/** A cubic Bézier piece: start, two handles, end. */
export type Cubic = [Vec, Vec, Vec, Vec];
/** Closed smooth curves with the same direction rule as `Ink`. Each piece starts where the one before it ends. */
export type Outline = Cubic[][];
export type Box = { x: number; y: number; w: number; h: number };

/** photo: lines on any paper. sheet: the printed sheet. drawn: written on screen. suggested: made up in the person's style. */
export type Source = "photo" | "sheet" | "drawn" | "suggested";
/** Why a letter deserves a look. unsure: may be another letter. touching: cut apart from a neighbour. */
export type Flag = "unsure" | "touching" | "faint" | "cut-off";

/** One writing of one character. A person can have several of the same character. */
export type Letter = {
  id: string;
  /** Exactly one character: one code point, composed form. */
  ch: string;
  source: Source;
  ink: Ink;
  /** 0 to 1: how sure we are that this is that character, cleanly cut out. 1 once the person has confirmed or drawn it. */
  sure: number;
  flags?: Flag[];
  /** The place on the straightened page, in that picture's pixels. */
  from?: { page: string; box: Box };
  /** The path of the pen and its width, when known (drawn and suggested letters). */
  strokes?: Vec[][];
  pen?: number;
  /** The person's own fine tuning, applied after everything automatic. Font units; scale 1 is unchanged. */
  tweak?: { dx?: number; dy?: number; scale?: number; before?: number; after?: number };
};

/** How this person spaces their writing, measured on the page between the edges of the ink. Font units. */
export type Rhythm = {
  /** Neighbours seen on the page: left, right, and the gap between their bounding boxes. Negative when they overlap. */
  pairs: [left: string, right: string, gap: number][];
  /** Usual gap between words. */
  word: number;
};

export type Settings = {
  /** -1 thinnest, 0 as written, 1 thickest. */
  weight: number;
  /** 0 exactly as written, 1 every letter on the line and at an even size. */
  neat: number;
  /** Extra space between letters in font units, -60 to 120. */
  spacing: number;
  /** Space between words, 1 is the usual. 0.5 to 2. */
  wordSpace: number;
  /** Degrees added to the lean, positive leans right. -15 to 15. */
  slant: number;
  /** Take turns between several writings of the same letter while typing. */
  vary: boolean;
  /** Use suggested letters for characters the person has not written. */
  fill: boolean;
};
/** How far the sliders go. */
export const RANGES = { weight: [-1, 1], neat: [0, 1], spacing: [-60, 120], wordSpace: [0.5, 2], slant: [-15, 15] } as const;
export const DEFAULTS: Settings = { weight: 0, neat: 0.5, spacing: 0, wordSpace: 1, slant: 0, vary: true, fill: true };

export type Project = {
  v: 1;
  id: string;
  name: string;
  author?: string;
  /** Any order. */
  letters: Letter[];
  /** The writing to use first for a character, when the person has picked one. Letter ids by character. */
  main?: Record<string, string>;
  /** Letter ids the person has taken out. */
  off?: string[];
  rhythm?: Rhythm;
  settings: Settings;
};

/** One glyph, ready to be written into a font file. Ink is already placed: x = 0 is where the previous letter ends. */
export type GlyphSpec = {
  /** Unique, from A-Z a-z 0-9 . _ and not starting with a digit or dot, except ".notdef". */
  name: string;
  /** Characters that show this glyph. Empty for alternates. */
  codes: number[];
  outline: Outline;
  advance: number;
  /** Where marks attach, for letters that take accents. */
  anchor?: { top?: Vec; bottom?: Vec };
};
export type FontSpec = {
  family: string;
  style: "Light" | "Regular" | "Bold";
  weight: 300 | 400 | 700;
  author?: string;
  /** Positive up. The descender is negative. */
  ascender: number;
  descender: number;
  /** How far the glyphs of the whole family reach up and down, when its styles travel together. Windows takes the line height of old programs from it. */
  reach?: [top: number, bottom: number];
  xHeight: number;
  capHeight: number;
  /** The first glyph is ".notdef". */
  glyphs: GlyphSpec[];
  /** Other writings of a glyph, by glyph name, in the order they take turns. */
  alternates: Record<string, string[]>;
  /** Pair kerning by glyph name. Alternates are listed too when they need it. */
  kerning: { left: string; right: string; by: number }[];
  /** Several glyphs shown as one, by glyph name. */
  ligatures: { from: string[]; to: string }[];
};
export type FontFormat = "ttf" | "otf" | "woff" | "woff2";
