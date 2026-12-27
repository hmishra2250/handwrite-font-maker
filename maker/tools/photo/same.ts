// Checks that the app gives the same answers as the trained network: the letter reader, the fast way and the plain one, or the cutting network.
// node tools/run.mjs tools/photo/same.ts EXPECTED.json [READER.bin or CUTTER.bin]
import { readFileSync } from "node:fs";
import { makeCutter, SIDE } from "@/lib/photo/cut";
import { CELLS, MEASURES } from "@/lib/photo/pieces";
import { makeReader } from "@/lib/photo/reader";
const bytes = readFileSync(process.argv[3] ?? "public/reader.bin"), file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer;
const { rows, answers } = JSON.parse(readFileSync(process.argv[2], "utf8")) as { rows: number[][]; answers: number[][] };
if (rows[0].length > 4000) {
  const S = SIDE * SIDE, k = rows.length, views = new Float32Array(k * S * 2), measures = new Float32Array(k * 5), names = new Int32Array(k * 3), cutter = makeCutter(file)!;
  rows.forEach((r, i) => {
    for (let j = 0; j < S; j++) (views[(i * S + j) * 2] = (r[2 * j] >> 4) / 15), (views[(i * S + j) * 2 + 1] = (r[2 * j] & 15) / 15);
    for (let j = 0; j < 3; j++) names[i * 3 + j] = r[2 * S + j] === 255 ? -1 : r[2 * S + j];
    for (let j = 0; j < 5; j++) measures[i * 5 + j] = r[2 * S + 3 + j] / 40 - 2;
  });
  for (let i = 0; i < 6; i++) cutter.cut(views, measures, names, k);
  const t = process.cpuUsage(), y = cutter.cut(views, measures, names, k), ms = process.cpuUsage(t).user / 1000 / k;
  let worst = 0, sum = 0, ink = 0, same = 0;
  answers.forEach((a, i) => a.forEach((v, j) => {
    if (!rows[i][2 * j]) return;
    const d = Math.abs(1 / (1 + Math.exp(-v)) - 1 / (1 + Math.exp(-y[i * S + j])));
    worst = Math.max(worst, d), (sum += d), ink++, (same += v > 0 === y[i * S + j] > 0 ? 1 : 0);
  }));
  console.log(`cutting network: ${ink} spots with ink, ${((100 * same) / ink).toFixed(2)}% with the same answer, difference ${(sum / ink).toFixed(4)} on average and ${worst.toFixed(3)} at most, ${ms.toFixed(2)} ms a letter`);
  process.exit();
}
const n = rows.length, x = new Float32Array(n * CELLS), m = new Float32Array(n * MEASURES);
rows.forEach((r, i) => {
  for (let k = 0; k < CELLS / 2; k++) {
    x[i * CELLS + 2 * k] = (r[k] >> 4) / 15;
    x[i * CELLS + 2 * k + 1] = (r[k] & 15) / 15;
  }
  for (let k = 0; k < MEASURES; k++) m[i * MEASURES + k] = r[CELLS / 2 + 1 + k] / 64 - (k === 3 ? 2 : 0);
});
for (const plain of [false, true]) {
  const reader = makeReader(file, plain), t = process.cpuUsage(), y = reader.read(x, m, n), first = process.cpuUsage(t).user / 1000;
  for (let i = 0; i < 8; i++) reader.read(x, m, n);
  const u = process.cpuUsage();
  for (let i = 0; i < 8; i++) reader.read(x, m, n);
  const each = process.cpuUsage(u).user / 1000 / 8 / n;
  let worst = 0, same = 0;
  answers.forEach((a, i) => {
    const top = Math.max(...a), e = a.map((v) => Math.exp(v - top)), s = e.reduce((p, q) => p + q, 0), row = [...y.subarray(i * reader.answers, (i + 1) * reader.answers)];
    e.forEach((v, k) => (worst = Math.max(worst, Math.abs(v / s - row[k]))));
    if (row.indexOf(Math.max(...row)) === a.indexOf(top)) same++;
  });
  console.log(`${plain ? "plain" : "fast "}: same best answer ${same}/${n}, largest difference ${worst.toFixed(4)}, first ${first.toFixed(0)} ms, then ${each.toFixed(3)} ms a picture`);
}
