// What a visitor would get from each test photo, one line of JSON a photo, for the published numbers:
// node tools/run.mjs tools/photo/report.ts PHOTO_DIR[,PHOTO_DIR] [--part 1/3] > part1.jsonl
import { readdirSync, readFileSync } from "node:fs";
import { align, lookWith, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import { cutAnew } from "@/lib/photo/words";
import { COPY_LINES } from "@/lib/lines";
import { judge, judgeApp } from "./judge";
import { loadTruth, openReader, OURS, page, prepare } from "./load";

const at = process.argv.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : process.argv[at + 1].split("/").map(Number), b = readFileSync("public/cutter.bin");
const reader = openReader(OURS), text = readText(COPY_LINES), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)!;
const photos = process.argv[2].split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1);
for (const f of photos) {
  const truth = loadTruth(f), about = { photo: f.split("/").pop(), writer: truth.writer, paper: truth.paper, pen: truth.pen, letters: truth.letters.length, chars: new Set(truth.letters.map((l) => l.ch)).size };
  const r = await prepare(f, reader, "app", ""), sheet = r?.sheet;
  if (!r || !sheet) {
    console.log(JSON.stringify({ ...about, refused: true }));
    continue;
  }
  const see = (q: typeof r.p) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), { pieces: p, alignment: a } = cutAnew(r.p, align(r.p, text, r.g, r.pen, r.size, r.look), text, cutter, see, r.pen, r.size);
  const j = judge({ ...r, p }, a, truth), app = judgeApp(sheet, { ...r, p }, a, text, j.right, j.chars);
  // `bad` marks a wrong character with ~ when the app asks about it and with ! when it does not.
  console.log(JSON.stringify({ ...about, found: truth.letters.length - j.missed.length, right: app.got, silent: app.silent, asks: app.asks, turns: app.turns, turnsWrong: app.off, bad: app.bad.trim() }));
}
