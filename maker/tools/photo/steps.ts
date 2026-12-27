// Where a photo gets stuck: every step is printed when it begins, with its time and the memory in use, so that the last line names the culprit.
// node tools/run.mjs tools/photo/steps.ts READER.bin[+SECOND.bin] CUTTER.bin MANIFEST.jsonl PICTURE_DIR FILE
import { readFileSync } from "node:fs";
import { readPhoto } from "@/lib/photo";
import { makeCutter } from "@/lib/photo/cut";
import { loadPhoto, openReader } from "./load";

const [readers, cut, manifest, dir, file] = process.argv.slice(2), b = readFileSync(cut), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
const page = readFileSync(manifest, "utf8").trim().split("\n").map((l) => JSON.parse(l) as { file: string; text: string[] }).find((p) => p.file === file);
if (!page) throw new Error(`${file} is not in ${manifest}`);
const { data, w, h } = await loadPhoto(`${dir}/${file}`), reader = openReader(readers), t0 = performance.now();
const say = (s: string) => console.log(`${file} ${Math.round(performance.now() - t0)} ms ${s} heap ${Math.round(process.memoryUsage().heapUsed / 1e6)} MB`);
say(`${w}x${h}, ${page.text.join("").length} letters`);
const r = readPhoto(data, w, h, page.text, reader, "p1", (s) => say(String(s)), false, cutter);
say(r.ok ? `ok, ${r.pieces.list.length} pieces, ${r.letters.length} letters` : `not ok: ${JSON.stringify(r).slice(0, 200)}`);
