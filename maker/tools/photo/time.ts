// How long each step of reading a photo takes, the first time (as a visitor feels it) and once the code is warm.
// node tools/run.mjs tools/photo/time.ts READER.bin[+SECOND.bin] CUTTER.bin|- PHOTO.jpg ...
import { readFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { readPhoto } from "@/lib/photo";
import { makeCutter } from "@/lib/photo/cut";
import { loadPhoto, openReader } from "./load";

const open = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}, [file, cut, ...photos] = process.argv.slice(2), reader = openReader(file), cutter = cut === "-" ? null : makeCutter(open(cut));
for (const f of [photos[0], ...photos]) {
  const { data, w, h } = await loadPhoto(f), at: [string, number][] = [], now = () => performance.now(), r = readPhoto(data, w, h, COPY_LINES, reader, "p1", (s) => at.push([s, now()]), false, cutter);
  at.push(["end", now()]);
  console.log(f.split("/").pop(), `${w}x${h}`, at.slice(0, -1).map(([s, t], i) => `${s} ${Math.round(at[i + 1][1] - t)}`).join("  "), "| all", Math.round(at[at.length - 1][1] - at[0][1]), "ms", r.ok ? `${r.pieces.list.length} pieces, ${r.letters.length} letters` : r.why);
}
