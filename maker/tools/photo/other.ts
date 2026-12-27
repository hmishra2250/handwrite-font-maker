// How well do the right lines fit a photo, and how well do other texts? Finds the limit below which a page does not say what we think.
// node tools/run.mjs tools/photo/other.ts PHOTO_DIRS CACHE_DIR READER_FILE [--part 1/4]
import { readdirSync, readFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { align, fitOf, oneReads, readText } from "@/lib/photo/align";
import { makeReader } from "@/lib/photo/reader";
import { prepare } from "./load";

const [dirs, cache, file, , part = "1/1"] = process.argv.slice(2), [a, b] = part.split("/").map(Number);
const bytes = readFileSync(file), reader = makeReader(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer), name = file.split("/").pop()!;
const TEXTS: Record<string, readonly string[]> = {
  right: COPY_LINES, first: COPY_LINES.slice(0, 1),
  letter: ["Dear Sam, thank you for the lovely flowers", "they stand on the kitchen table and I look at", "them every morning when I have my coffee.", "We should meet again soon, maybe in June?", "Give my love to everybody at home", "Yours, Kate"],
  list: ["milk, eggs, bread, 2 kg potatoes", "call the dentist at 10:30", "rent 1450 due on Friday", "book train to Leeds", "birthday card for Tom", "water the plants"],
  german: ["Falsches Üben von Xylophonmusik quält", "jeden größeren Zwerg. Zwölf Boxkämpfer", "jagen Viktor quer über den großen Sylter Deich", "Heute ist ein schöner Tag im Januar"],
};
for (const f of dirs.split(",").flatMap((d) => readdirSync(d).filter((x) => x.endsWith(".jpg")).map((x) => `${d}/${x}`)).filter((_, i) => i % b === a - 1)) {
  const r = await prepare(f, reader, name, cache);
  if (r) console.log(["FIT", f.split("/").pop(), ...Object.values(TEXTS).map((t) => { const a = align(r.p, readText(t), r.g, r.pen, r.size, r.look); return `${fitOf(r.p, a).toFixed(3)}${oneReads(a) ? " reads" : ""}`; })].join("\t"));
}
