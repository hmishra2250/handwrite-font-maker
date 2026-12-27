// Pictures without a sheet must be told apart: node tools/run.mjs tools/sheet/none.ts PICTURE...
import { basename } from "node:path";
import { median } from "@/lib/pen/geom";
import { findMarks } from "@/lib/sheet/marks";
import { looksLikeSheet, readSheet } from "@/lib/sheet/read";
import { loadPhoto } from "../photo/load";

const ms: number[] = [];
let wrong = 0;
for (const file of process.argv.slice(2)) {
  const photo = await loadPhoto(file).catch(() => null);
  if (!photo) {
    console.log(basename(file), "cannot be opened");
    continue;
  }
  const { data, w, h } = photo, from = process.cpuUsage(), looks = looksLikeSheet(data, w, h), t = process.cpuUsage(from), read = readSheet(data, w, h), say = read.ok ? "READ" : read.why;
  ms.push((t.user + t.system) / 1000);
  if (looks || say !== "no-sheet") console.log(basename(file), looks, say, findMarks(data, w, h).length, ++wrong);
}
console.log(`${ms.length} pictures, ${wrong} taken for a sheet; looking takes ${median(ms).toFixed(0)} ms CPU, at most ${Math.max(...ms).toFixed(0)}`);
