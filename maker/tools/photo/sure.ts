// Writes down everything that might say whether a letter from a photo is right, and whether it is. tools/photo/sure.py finds out how much each of it counts.
// node tools/run.mjs tools/photo/sure.ts READER.bin CUTTER.bin CACHE OUT.jsonl PHOTO_DIR... [--part 1/4]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { alike, choose } from "@/lib/glyphs/choose";
import { measure } from "@/lib/glyphs/measure";
import { linesOf, neaten } from "@/lib/glyphs/neat";
import { COPY_LINES } from "@/lib/lines";
import { align, boxOf, lookWith, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import { cluesOf } from "@/lib/photo/sure";
import { outline, trace } from "@/lib/photo/trace";
import { cutAnew } from "@/lib/photo/words";
import { DEFAULTS } from "@/lib/types";
import { judge } from "./judge";
import { loadTruth, openReader, page, prepare } from "./load";

const open = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}, args = process.argv.slice(2), at = args.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : args.splice(at, 2)[1].split("/").map(Number), [file, cut, cache, to, ...dirs] = args;
const reader = openReader(file), cutter = makeCutter(open(cut))!, text = readText(COPY_LINES), out: string[] = [];
for (const f of dirs.flatMap((d) => readdirSync(d).filter((x) => x.endsWith(".json")).map((x) => `${d}/${x.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1)) {
  const r = await prepare(f, reader, file.split("/").pop()!, cache), sheet = r?.sheet;
  if (!r || !sheet) continue;
  const first = align(r.p, text, r.g, r.pen, r.size, r.look), { pieces: p, alignment: a } = cutAnew(r.p, first, text, cutter, (q) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), r.pen, r.size);
  const truth = loadTruth(f), j = judge({ ...r, p }, a, truth), frame = { ...sheet, edge: { w: sheet.ink.w, h: sheet.ink.h, d: new Float32Array(sheet.ink.d.length).fill(0.5 * sheet.full) }, noise: 0 };
  const { letters } = trace(frame, p, a, text, "p1", sheet.photo), { doubts, pen } = choose({ v: 1, id: "", name: "", letters, settings: DEFAULTS }), all = letters.map(measure), lines = linesOf(all, []);
  const clues = cluesOf(p, a, text, r.pen, r.size);
  letters.forEach((l, k) => {
    const i = Number(l.id.slice(3)), m = a.matches[i], w = all[k], near = [a.matches[i - 1], a.matches[i + 1]].map((q) => (q && q.line === m.line && Math.abs(q.at - m.at) === 1 ? q.chance * q.whole : -1)), like = all.flatMap((o) => (o !== w && o.letter.ch === l.ch ? [[a.matches[Number(o.letter.id.slice(3))].at, alike(w, o)]] : [])), same = like.map(([, v]) => v).sort((x, y) => y - x);
    const mine = Uint8Array.from({ length: p.list.length + 1 }, (_, q) => (m.pieces.includes(q) ? 1 : 0)), shape = outline(frame, p, mine, 1, boxOf(p, m.pieces))!, was = first.matches.find((q) => q.at === m.at);
    out.push(JSON.stringify({
      photo: f.split("/").pop(), writer: truth.writer, ch: l.ch, at: m.at, right: j.right[i] ? 1 : 0, chance: m.chance, whole: m.whole, place: m.place, belief: m.belief, clear: m.clear ?? 0,
      cuts: shape.cuts.length, dark: shape.dark / sheet.full, flags: l.flags ?? [], sure: l.sure, doubt: doubts.get(l.id) ?? 0, near, same, like, tall: w.body.h, pieces: w.pieces, pen: w.pen / pen, scale: neaten(w, lines, 1).scale, clues: clues(m, l.ink), found: was ? 1 : 0, moved: was && was.chance === m.chance ? 0 : 1, chars: [...j.chars].join(""),
    }, (_, v) => (typeof v === "number" ? +v.toFixed(5) : v)));
  });
}
writeFileSync(to, out.join("\n") + "\n");
