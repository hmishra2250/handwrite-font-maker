// Which written lines are not part of the text? Prints for every written line how well its letters read, once with all the text and once with only its first lines.
// node tools/run.mjs tools/photo/extra.ts READER.bin MANIFEST.jsonl PICTURE_DIR OUT.jsonl [--part 1/4] [--every 9] [--from 0]
import { readFileSync, writeFileSync } from "node:fs";
import { align, guess, lookWith, readText } from "@/lib/photo/align";
import { makeFrame } from "@/lib/photo/frame";
import { cutPieces } from "@/lib/photo/pieces";
import { makeReader } from "@/lib/photo/reader";
import { loadPhoto } from "./load";

const args = process.argv.slice(2), opt = (n: string, or: string) => (args.includes(`--${n}`) ? args.splice(args.indexOf(`--${n}`), 2)[1] : or), [part, parts] = opt("part", "1/1").split("/").map(Number), every = Number(opt("every", "1")), from = Number(opt("from", "0"));
const [r, manifest, dir, out] = args, b = readFileSync(r), reader = makeReader(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer), rows: string[] = [];
for (const line of readFileSync(manifest, "utf8").trim().split("\n").filter((_, i) => i % every === from).filter((_, i) => i % parts === part - 1)) {
  const { file, text: lines } = JSON.parse(line) as { file: string; text: string[] }, { data, w, h } = await loadPhoto(`${dir}/${file}`), f = makeFrame(data, w, h);
  if (!f) continue;
  const p = cutPieces(f.on, f.ink, f.size, f.pen, undefined, f.full), guesses = guess(p, reader, f.pen, f.size);
  for (const first of [99, 3]) {
    const text = readText(lines.slice(0, first)), a = align(p, text, guesses, f.pen, f.size, lookWith(p, reader, f.pen, f.size));
    for (let k = 0; k < p.lines; k++) {
      const m = a.matches.filter((q) => q.line === k), ink = p.list.filter((q) => q.line === k), left = a.left.filter((i) => p.list[i - 1].line === k).reduce((s, i) => s + p.list[i - 1].size, 0) / Math.max(1, ink.reduce((s, q) => s + q.size, 0));
      const mean = (v: number[]) => v.reduce((s, n) => s + n, 0) / Math.max(1, v.length), y = mean(ink.map((q) => (q.y0 + q.y1) / 2));
      rows.push(JSON.stringify({ file, first, k, y, n: m.length, pieces: ink.length, chance: mean(m.map((q) => q.chance)), log: mean(m.map((q) => Math.log(Math.max(1e-4, q.chance)))), good: mean(m.map((q) => Number(q.chance > 0.5))), belief: mean(m.map((q) => q.belief)), left, says: m.map((q) => q.ch).join(""), lines: [...new Set(m.map((q) => text.chars[q.at].line))] }));
    }
  }
}
writeFileSync(out, rows.join("\n") + "\n");
