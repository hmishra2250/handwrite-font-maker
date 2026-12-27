// Lets real pages label themselves: the text is known, the matching finds the letters, and only those it is sure of become examples.
// node tools/run.mjs tools/photo/label.ts MANIFEST.jsonl PICTURE_DIR READER.bin OUT.bin [--part 1/4] [--sure 0.9] [--set trn] [--every 1] [--cache DIR] [--notes FILE.jsonl] [--skip a.jpg,b.jpg]   READER may be several: a.bin+b.bin
// A line of the manifest: {"file", "writer", "set", "text": ["line", ...]}
import { appendFileSync, closeSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { align, boxOf, readText } from "@/lib/photo/align";
import { CLASSES } from "@/lib/photo/classes";
import { openReader, prepare } from "./load";
import { emit } from "./record";

type Page = { file: string; writer: string; set: string; text: string[] };
const [manifest, dir, file, out] = process.argv.slice(2), opt = (n: string, or: string) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : or);
const [a, b] = opt("part", "1/1").split("/").map(Number), sure = Number(opt("sure", "0.9")), set = opt("set", ""), every = Number(opt("every", "1")), notes = opt("notes", "");
const skip = opt("skip", "").split(","), chance = Number(opt("chance", "0.5")), reader = openReader(file), fd = openSync(out, "w"), tally = { letters: 0, not: 0 }, seen = { pages: 0, letters: 0, sure: 0 };
if (notes) writeFileSync(notes, "");
let state = 12345 + a;
const rnd = () => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
const pages = readFileSync(manifest, "utf8").trim().split("\n").map((l) => JSON.parse(l) as Page).filter((p) => (!set || p.set === set) && !skip.includes(p.file)).filter((_, i) => i % every === 0).filter((_, i) => i % b === a - 1);
for (const page of pages) {
  // A page that breaks the program is not worth stopping for.
  const r = await prepare(`${dir}/${page.file}`, reader, file.split("/").pop()!, opt("cache", ""), page.text).catch((e) => (console.log(page.file, e.message), null));
  if (!r) {
    console.log("nothing on", page.file);
    continue;
  }
  const text = readText(page.text), { p } = r, m = align(p, text, r.g, r.pen, r.size, r.look);
  const share = p.list.map((q) => new Map([[-1, q.size]])), total = m.matches.map(() => 0);
  m.matches.forEach((q, k) => {
    if (q.belief < sure || q.chance < chance || q.place < 0.05 || !CLASSES.includes(q.ch)) return;
    for (const i of q.pieces) share[i - 1] = new Map([[k, p.list[i - 1].size]]), (total[k] += p.list[i - 1].size);
  });
  emit(p, { share, total, cls: (o) => CLASSES.indexOf(m.matches[o].ch) }, r.pen, r.size, 2.4 * r.size, rnd, fd, tally);
  const good = total.filter(Boolean).length;
  seen.pages++, (seen.letters += m.matches.length), (seen.sure += good);
  if (notes) appendFileSync(notes, JSON.stringify({ file: page.file, writer: page.writer, chars: text.chars.length, found: m.matches.length, sure: good, size: r.size, letters: m.matches.map((q) => [q.ch, +q.belief.toFixed(3), +q.chance.toFixed(3), +q.place.toFixed(2), ...Object.values(boxOf(p, q.pieces)).map(Math.round)]) }) + "\n");
}
closeSync(fd);
console.log(out, JSON.stringify({ ...seen, examples: tally }), "cpu s", (process.cpuUsage().user / 1e6).toFixed(0));
