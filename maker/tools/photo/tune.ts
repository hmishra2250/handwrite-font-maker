// Tries other prices for the matching on prepared photos: node tools/run.mjs tools/photo/tune.ts PHOTO_DIR CACHE_DIR READER_FILE [--part 1/4] [--cut CUTTER_FILE] name=v1,v2,v3 ...
// Names are those of PRICE, of LIMIT, and with "w." in front those of WORDS. A line PHOTO for each photo and setting, a line RUN with the sums.
import { readdirSync, readFileSync } from "node:fs";
import { align, lookWith, PRICE, readText, type Alignment } from "@/lib/photo/align";
import { LIMIT, makeCutter, recut } from "@/lib/photo/cut";
import { cutAnew, WORDS } from "@/lib/photo/words";
import { COPY_LINES } from "@/lib/lines";
import { judge, judgeApp } from "./judge";
import { type Page, type Prepared, type Truth, loadTruth, openReader, prepare } from "./load";

const [dirs, cache, file, ...rest] = process.argv.slice(2), at = rest.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : rest[at + 1].split("/").map(Number);
const open = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}, reader = openReader(file), text = readText(COPY_LINES), name = file.split("/").pop()!, c = rest.indexOf("--cut"), cutter = c < 0 ? null : makeCutter(open(rest[c + 1]));
// The list comes from the answers, so that a photo that is missing stops the run instead of making it look better or worse.
const photos = dirs.split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1), ready: { f: string; r: Prepared; truth: Truth; page: Page }[] = [];
for (const f of photos) {
  const r = await prepare(f, reader, name, cache);
  if (r) ready.push({ f, r, truth: loadTruth(f), page: r.sheet });
}
// The matching costs most of the time, so it runs again only when one of its own prices changes.
let kept = "", firsts: Alignment[] = [];
const run = (label: string) => {
  if (kept !== JSON.stringify(PRICE)) (kept = JSON.stringify(PRICE)), (firsts = ready.map(({ r }) => align(r.p, text, r.g, r.pen, r.size, r.look)));
  const s = { letters: 0, right: 0, chars: 0, got: 0, silent: 0, asks: 0, whole: 0, turns: 0, off: 0 };
  for (const [i, { f, r, truth, page }] of ready.entries()) {
    const see = (q: typeof r.p) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), { pieces: p, alignment: a } = cutter && cutting ? (whole ? cutAnew : recut)(r.p, firsts[i], text, cutter, see, r.pen, r.size) : { pieces: r.p, alignment: firsts[i] };
    const j = judge({ ...r, p }, a, truth), app = judgeApp(page, { ...r, p }, a, text, j.right, j.chars);
    s.letters += truth.letters.length, s.right += truth.letters.length - j.missed.length, s.chars += j.chars.size, s.got += app.got, s.silent += app.silent, s.asks += app.asks, s.whole += j.whole, s.turns += app.turns, s.off += app.off;
    console.log(["PHOTO", label, f.split("/").slice(-2).join("/"), truth.pen, truth.paper, j.chars.size, app.got, app.silent, app.asks, app.bad, r.fit.toFixed(3), r.size.toFixed(1), j.missed.length].join("\t"));
  }
  return s;
};
// One line for each setting, as numbers that can be added up over the parts.
const usual = { ...PRICE }, limits = { ...LIMIT }, wordy = { ...WORDS }, say = (label: string) => {
  const s = run(label);
  console.log(["RUN", label, s.letters, s.right, s.chars, s.got, s.silent, s.asks, s.whole, s.turns, s.off].join("\t"));
};
let cutting = false, whole = false;
say("usual");
if (cutter) (cutting = true), say("cut anew"), (whole = true), say("and word by word");
for (const r of rest.filter((x) => x.includes("="))) {
  const [key, values] = r.split("=");
  for (const v of values.split(",")) {
    Object.assign(PRICE, usual), Object.assign(LIMIT, limits), Object.assign(WORDS, wordy);
    // Several at once: a+b=1+2,3+4
    key.split("+").forEach((k, i) => {
      const [all, name] = k.startsWith("w.") ? [WORDS as Record<string, number>, k.slice(2)] : [(k in LIMIT ? LIMIT : PRICE) as Record<string, number>, k];
      if (!(name in all)) throw new Error(`There is no ${k}`);
      all[name] = Number(v.split("+")[i]);
    });
    say(`${key}=${v}`);
  }
}
