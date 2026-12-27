// Every letter that goes into the font wrong without a question, as a picture: its own ink red, other ink grey, what was really written there blue.
// node tools/run.mjs tools/photo/silent.ts READERS CUTTER.bin CACHE OUT.jsonl DIR... [--part 1/4] [--asked]      OUT holds a line per letter with its picture as RGB bytes; --asked shows those the app asks about instead
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { align, boxOf, lookWith, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import type { Pieces } from "@/lib/photo/pieces";
import { cutAnew } from "@/lib/photo/words";
import { judge, judgeApp } from "./judge";
import { loadTruth, openReader, prepare } from "./load";
import { paths } from "./owner";

const args = process.argv.slice(2), at = args.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : args[at + 1].split("/").map(Number), asked = args.includes("--asked"), [files, cut, cache, to, ...dirs] = args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
const reader = openReader(files), b = readFileSync(cut), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)!, text = readText(COPY_LINES), out: string[] = [];
const photos = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1);
for (const f of photos) {
  const r = await prepare(f, reader, files.split("/").pop()!, cache);
  if (!r) continue;
  const truth = loadTruth(f), look = (q: Pieces) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), first = align(r.p, text, r.g, r.pen, r.size, r.look), { pieces: p, alignment: a } = cutAnew(r.p, first, text, cutter, look, r.pen, r.size);
  const j = judge({ ...r, p }, a, truth), app = judgeApp(r.sheet, { ...r, p }, a, text, j.right, j.chars), lines = paths(truth, r.toPhoto);
  for (const word of app.bad.trim().split(" ").filter((w) => w.endsWith(asked ? "~" : "!"))) {
    const ch = word[0], i = app.picks.get(ch);
    if (i === undefined) continue;
    const m = a.matches[i], box = boxOf(p, m.pieces), far = Math.round(r.size * 0.9), x0 = Math.max(0, box.x0 - far), y0 = Math.max(0, box.y0 - far), w = Math.min(p.w - 1, box.x1 + far) - x0 + 1, h = Math.min(p.h - 1, box.y1 + far) - y0 + 1, px = Buffer.alloc(w * h * 3, 255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const q = p.map[(y + y0) * p.w + x + x0];
      if (q) px.set(m.pieces.includes(q) ? [225, 60, 60] : [185, 185, 185], (y * w + x) * 3);
    }
    truth.letters.forEach((t, l) => {
      if (t.ch !== ch) return;
      for (const line of lines[l]) for (const [u, v] of line) {
        const x = Math.round(u) - x0, y = Math.round(v) - y0;
        if (x >= 0 && y >= 0 && x < w && y < h) px.set([20, 60, 220], (y * w + x) * 3);
      }
    });
    out.push(JSON.stringify({ photo: f.split("/").slice(-2).join("/"), writer: truth.writer, ch, chance: m.chance, whole: m.whole, place: m.place, clear: m.clear, w, h, px: px.toString("base64") }));
  }
}
writeFileSync(to, out.join("\n") + (out.length ? "\n" : ""));
