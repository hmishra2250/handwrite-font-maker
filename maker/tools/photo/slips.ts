// People make slips when they copy: a word left out, written twice or crossed out, a letter wrong. Here the photo stays and the text we lay over it is
// changed instead, which is the same thing seen from the other side. node tools/run.mjs tools/photo/slips.ts PHOTO_DIRS CACHE READER CUTTER [--part 1/4] [--every 3] [letter=4.6, s.firm=0.8: other prices]
import { readdirSync, readFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { align, lookWith, PRICE, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import { SLIP } from "@/lib/photo/slips";
import { cutAnew } from "@/lib/photo/words";
import { judge, judgeApp } from "./judge";
import { loadTruth, openReader, page, prepare } from "./load";

const args = process.argv.slice(2), opt = (n: string, or: string) => (args.includes(`--${n}`) ? args.splice(args.indexOf(`--${n}`), 2)[1] : or), [part, parts] = opt("part", "1/1").split("/").map(Number), every = Number(opt("every", "1"));
const [dirs, cache, file, cut, ...sets] = args, raw = readFileSync(cut), reader = openReader(file), cutter = makeCutter(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length) as ArrayBuffer)!, name = file.split("/").pop()!;
/** Each slip gives the text and says which letters of the page it still has: all but those from `without`, counted in the usual text without spaces. */
type Slip = { lines: string[]; without?: [number, number] };
const usual = [...COPY_LINES], line = (k: number, f: (words: string[]) => string[]) => usual.map((l, i) => (i === k ? f(l.split(" ")).join(" ") : l));
/** The page has a word that the text does not. */
const more = (k: number, w: number): Slip => {
  const before = usual.slice(0, k).join("").replace(/ /g, "").length + usual[k].split(" ").slice(0, w).join("").length;
  return { lines: line(k, (x) => x.filter((_, i) => i !== w)), without: [before, before + usual[k].split(" ")[w].length] };
};
const SLIPS: Record<string, Slip> = {
  "no slip": { lines: usual },
  "a word left out": { lines: line(0, (w) => [...w.slice(0, 4), "really", ...w.slice(4)]) },
  "a word left out at the start": { lines: line(1, (w) => ["please", ...w]) },
  "two words left out": { lines: line(1, (w) => [...w.slice(0, 3), "quite", "often", ...w.slice(3)]) },
  "a word too many": more(0, 4),
  "a word too many near the end": more(1, 6),
  "letters wrong": { lines: line(0, (w) => w.map((x) => (x === "quick" ? "quik" : x === "jumps" ? "jumpes" : x === "brown" ? "bruwn" : x))) },
  "another ending": { lines: line(0, (w) => w.map((x) => (x === "jumps" ? "jumpd" : x === "dog" ? "dos" : x))) },
  "two capitals swapped": { lines: line(2, (w) => w.map((x) => (x === "F" ? "G" : x === "G" ? "F" : x))) },
  "three capitals swapped": { lines: line(3, (w) => w.map((x) => ({ U: "W", V: "U", W: "V" })[x] ?? x)) },
  "a line left out": { lines: [...usual.slice(0, 2), "sphinx of black quartz judge my vow", ...usual.slice(2)] },
};
const photos = dirs.split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % every === 0).filter((_, i) => i % parts === part - 1);
for (const [key, value] of sets.map((s) => s.split("="))) Object.assign(key.startsWith("s.") ? SLIP : PRICE, { [key.replace("s.", "")]: Number(value) });
for (const f of photos) {
  const r = await prepare(f, reader, name, cache), truth = loadTruth(f), at = r!.sheet;
  if (!r) continue;
  for (const [label, { lines, without }] of Object.entries(SLIPS)) {
    const text = readText(lines), look = (q: typeof r.p) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), first = align(r.p, text, r.g, r.pen, r.size, r.look), { pieces, alignment } = cutAnew(r.p, first, text, cutter, look, r.pen, r.size);
    const here = without ? { ...truth, letters: truth.letters.filter((_, i) => i < without[0] || i >= without[1]) } : truth, j = judge({ ...r, p: pieces }, alignment, here), chars = new Set([...j.chars].filter((c) => text.chars.some((q) => q.ch === c))), app = judgeApp(at, { ...r, p: pieces }, alignment, text, j.right, chars);
    console.log(["RUN", label, here.letters.length, here.letters.length - j.missed.length, chars.size, app.got, app.silent, app.asks, app.turns, app.off, f.split("/").pop(), app.bad].join("\t"));
  }
}
