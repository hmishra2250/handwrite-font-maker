/** What the tests found. Every number here is counted from the files in public/tests/. */
export const TESTED = "2027-01-02";
/** The day we typed, saved and printed what /text-to-handwriting/ says about it. */
export const TYPED = "2026-12-27";
export const SIX = { photos: 194, people: 20, characters: 15520, right: 15366, silent: 13, silentFonts: 12, perfect: 146, asks: 4 };
/** Photos, characters, right ones, fonts without a mistake. */
type Row = [string, number, number, number, number];
export const PENS: Row[] = [["Ballpoint", 50, 4000, 3984, 40], ["Felt pen", 50, 4000, 3984, 45], ["Pencil", 47, 3760, 3728, 29], ["Marker", 47, 3760, 3670, 32]];
export const PAPERS: Row[] = [["Plain", 102, 8160, 8127, 83], ["Dotted", 10, 800, 794, 5], ["Squared", 21, 1680, 1653, 16], ["Lined", 61, 4880, 4792, 42]];
/** Photos with one thing made difficult on purpose. */
export const HARD: Row[] = [["Tablet, light on dark", 12, 960, 959, 11], ["Pink, blue, green or brown paper", 12, 960, 953, 10], ["Pen and thumb in the picture", 12, 960, 952, 6], ["Tablet, dark on light", 12, 960, 951, 9], ["Deep shadow across the sheet", 57, 4560, 4512, 43], ["Sent through a chat, small and coarse", 12, 960, 949, 6], ["Folded paper", 12, 960, 946, 9], ["Yellow legal pad", 9, 720, 708, 7], ["Light gel pen", 12, 960, 942, 10], ["Flash on the paper", 11, 880, 801, 4]];
export const FILES = { six: "/tests/six-lines-2027-01-02.csv", hard: "/tests/difficult-photos-2027-01-02.csv", others: "/tests/other-tools-2026-12-27.csv", real: "/tests/real-pages-2026-12-29.csv" };
/** Kilobytes of the networks that read a photo; tests/photo/networks.test.ts holds them against the files. */
export const KB = { reader: 80, reader2: 118, cutter: 335, all: 534 };
/** 100 % only when every single one is right. */
export const share = (right: number, of: number) => (right === of ? "100 %" : `${Math.min(99.9, (100 * right) / of).toFixed(1)} %`);
