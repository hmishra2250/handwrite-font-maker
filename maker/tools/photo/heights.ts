// How high, how deep and how wide people draw each character, measured on the training writers, in hundredths of the
// height of a small x. Writes lib/photo/heights.ts. node tools/run.mjs tools/photo/heights.ts
import { writeFileSync } from "node:fs";
import { CLASSES } from "@/lib/photo/classes";
import { median } from "@/lib/pen/geom";
import { SMALL } from "@/lib/scale";
import { readUji } from "../uji";
const all = readUji().filter((s) => s.set === "trn"), rows = new Map<string, number[][]>();
for (const writer of new Set(all.map((s) => s.writer))) {
  const mine = all.filter((s) => s.writer === writer).map((s) => ({ ch: s.ch, xs: s.strokes.flat().map((p) => p[0]), ys: s.strokes.flat().map((p) => p[1]) }));
  const small = mine.filter((s) => SMALL.includes(s.ch)), base = median(small.map((s) => Math.min(...s.ys))), xh = median(small.map((s) => Math.max(...s.ys))) - base;
  for (const s of mine) rows.set(s.ch, [...(rows.get(s.ch) ?? []), [(Math.max(...s.ys) - base) / xh, (Math.min(...s.ys) - base) / xh, (Math.max(...s.xs) - Math.min(...s.xs)) / xh]]);
}
// Signs the dataset lacks.
const guess: Record<string, [number, number, number]> = { "&": [1.6, -0.05, 0.95], "#": [1.5, 0, 0.95], "+": [0.95, 0.1, 0.8], "=": [0.75, 0.3, 0.75], "/": [1.65, -0.15, 0.6], "\\": [1.65, -0.15, 0.6], "*": [1.6, 0.9, 0.55], _: [-0.05, -0.12, 1], "[": [1.65, -0.1, 0.4], "]": [1.65, -0.1, 0.4], "{": [1.65, -0.1, 0.45], "}": [1.65, -0.1, 0.45], "|": [1.7, -0.25, 0.05], "^": [1.6, 1, 0.6], "~": [0.7, 0.4, 0.8], "`": [1.6, 1.3, 0.25], "£": [1.55, 0, 0.85] };
const spread = (v: number[], m: number) => median(v.map((x) => Math.abs(x - m))) * 1.4826, lines = CLASSES.map((ch) => {
  const r = rows.get(ch);
  if (!r) return [...guess[ch], 0.24, 0.2, 0.3];
  const col = (k: number) => r.map((x) => x[k]), t = median(col(0)), b = median(col(1)), w = median(col(2));
  return [t, b, w, Math.max(0.14, spread(col(0), t)), Math.max(0.12, spread(col(1), b)), Math.max(0.12, spread(col(2), w))];
}).map((r) => r.map((v) => Math.round(v * 100)).join(","));
writeFileSync("lib/photo/heights.ts", `/**
 * For each entry of CLASSES: usual top, bottom and width, then how much each varies between people, in hundredths of the
 * height of a small x. Made by tools/photo/heights.ts from the training writers of UJI Pen Characters v2.
 */
const ROWS = "${lines.join(" ")}";
export const HEIGHTS: number[][] = ROWS.split(" ").map((r) => r.split(",").map((v) => Number(v) / 100));
`);
console.log(CLASSES.map((c, i) => `${c} ${lines[i]}`).filter((_, i) => i % 6 === 0).join("  "));
