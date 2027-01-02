// What a visitor gets from each test photo, one line of JSON a photo, for the published numbers. It calls the same
// functions in the same order as the app (lib/studio/worker.ts), so a photo the app refuses is refused here too:
// node tools/run.mjs tools/photo/report.ts PHOTO_DIR[,PHOTO_DIR] [--part 1/3] [--only WORDS] > part1.jsonl
// `refused` is the app's reason; the counts beside it are what "read it anyway" would give.
import { readdirSync, readFileSync } from "node:fs";
import { choose } from "@/lib/glyphs/choose";
import { COPY_LINES } from "@/lib/lines";
import { readPhoto } from "@/lib/photo";
import { makeCutter } from "@/lib/photo/cut";
import { looksLikeSheet } from "@/lib/sheet/read";
import { doubtful } from "@/lib/studio/cells";
import { DEFAULTS } from "@/lib/types";
import { judge } from "./judge";
import { loadPhoto, loadTruth, openReader, OURS, type Prepared } from "./load";

const option = (name: string) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined), [part, parts] = (option("--part") ?? "1/1").split("/").map(Number), only = new RegExp(option("--only") ?? "."), b = readFileSync("public/cutter.bin");
const reader = openReader(OURS), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer);
const photos = process.argv[2].split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json") && only.test(f)).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1);
for (const f of photos) {
  const truth = loadTruth(f), about = { photo: f.split("/").pop(), writer: truth.writer, paper: truth.paper, pen: truth.pen, letters: truth.letters.length, chars: new Set(truth.letters.map((l) => l.ch)).size };
  const { data, w, h } = await loadPhoto(f), start = performance.now(), sheet = looksLikeSheet(data, w, h), first = readPhoto(data, w, h, COPY_LINES, reader, "p1", undefined, false, cutter), seconds = Math.round((performance.now() - start) / 100) / 10;
  const refused = first.ok ? (sheet ? "sheet" : undefined) : first.why, r = first.ok ? first : readPhoto(data, w, h, COPY_LINES, reader, "p1", undefined, true, cutter);
  if (!r.ok) {
    console.log(JSON.stringify({ ...about, refused, seconds }));
    continue;
  }
  const j = judge({ p: r.pieces, g: { slot: new Int32Array(0) }, toPhoto: r.frame.toPhoto, pen: r.frame.pen } as Prepared, r.alignment, truth), { writings } = choose({ v: 1, id: "", name: "", letters: r.letters, settings: DEFAULTS }), isRight = (id: string) => j.right[Number(id.slice(3))];
  let right = 0, silent = 0, asks = 0, turns = 0, turnsWrong = 0, bad = "";
  for (const c of j.chars) {
    const [one, ...others] = (writings.get(c) ?? []).map((q) => q.letter), flag = !one || doubtful(one, []);
    for (const o of others) turns++, (turnsWrong += isRight(o.id) ? 0 : 1);
    if (flag) asks++;
    if (one && isRight(one.id)) right++;
    // `bad` marks a wrong character with ~ when the app asks about it, with 0 when it made the letter up or left it out, and with ! when it says nothing.
    else (bad += `${c}${!one ? "0" : flag ? "~" : "!"} `), flag || silent++;
  }
  console.log(JSON.stringify({ ...about, ...(refused ? { refused } : {}), seconds, found: truth.letters.length - j.missed.length, right, silent, asks, turns, turnsWrong, bad: bad.trim() }));
}
