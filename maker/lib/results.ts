/** What the tests found. Every number here is counted from the files in public/tests/. */
export const TESTED = "2026-12-26";
/** The day we typed, saved and printed what /text-to-handwriting/ says about it. */
export const TYPED = "2026-12-27";
export const SIX = { photos: 60, people: 20, characters: 4800, right: 4692, silent: 19, silentFonts: 10, perfect: 43, asks: 4 };
/** Photos, characters, right ones, fonts without a mistake. */
export const PENS: [string, number, number, number, number][] = [["Ballpoint", 15, 1200, 1196, 12], ["Marker", 15, 1200, 1190, 10], ["Felt pen", 15, 1200, 1189, 11], ["Pencil", 15, 1200, 1117, 10]];
export const PAPERS: [string, number, number, number, number][] = [["Plain", 28, 2240, 2233, 22], ["Dotted", 6, 480, 477, 4], ["Squared", 4, 320, 312, 3], ["Lined", 22, 1760, 1670, 14]];
export const FILES = { six: "/tests/six-lines-2026-12-26.csv", others: "/tests/other-tools-2026-12-27.csv", real: "/tests/real-pages-2026-12-26.csv" };
/** Kilobytes of the networks that read a photo; tests/photo/networks.test.ts holds them against the files. */
export const KB = { reader: 80, reader2: 118, cutter: 335, all: 534 };
/** 100 % only when every single one is right. */
export const share = (right: number, of: number) => (right === of ? "100 %" : `${Math.min(99.9, (100 * right) / of).toFixed(1)} %`);
