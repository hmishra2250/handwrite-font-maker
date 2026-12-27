// A picture that is no page of writing, read anyway: the font must still come out whole.
// node tools/run.mjs tools/photo/odd.ts PICTURE.jpg ...
import { readFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { compileFont } from "@/lib/font";
import { buildSpec } from "@/lib/glyphs";
import { readPhoto } from "@/lib/photo";
import { makeCutter } from "@/lib/photo/cut";
import { DEFAULTS } from "@/lib/types";
import { loadPhoto, openReader, OURS } from "./load";

const b = readFileSync("public/cutter.bin"), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), reader = openReader(OURS);
for (const f of process.argv.slice(2)) {
  const { data, w, h } = await loadPhoto(f), r = readPhoto(data, w, h, COPY_LINES, reader, "p1", undefined, true, cutter);
  if (!r.ok) { console.log(f, r.why); continue; }
  const odd = r.letters.filter((l) => l.ink.some((ring) => ring.length < 3 || ring.some((p) => !p.every(Number.isFinite)))), wide = Math.max(...r.letters.flatMap((l) => l.ink.flat().map((p) => Math.abs(p[0])))), high = Math.max(...r.letters.flatMap((l) => l.ink.flat().map((p) => Math.abs(p[1]))));
  console.log(f.split("/").pop(), r.letters.length, "letters", odd.length, "odd", "widest", wide, "highest", high);
  try { console.log("font", (await compileFont(buildSpec({ v: 1, id: "x", name: "Odd", letters: r.letters, settings: DEFAULTS, rhythm: r.rhythm }), "otf")).length, "bytes"); } catch (e) { console.log((e as Error).stack?.split("\n").slice(0, 6).join("\n")); }
}
