// Why each character that is wrong in the font went wrong: where the ink of its letter ended up.
// node tools/run.mjs tools/photo/why.ts READERS CUTTER.bin CACHE OUT.tsv DIR... [--part 1/4]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { align, boxOf, lookWith, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import type { Pieces } from "@/lib/photo/pieces";
import { cutAnew } from "@/lib/photo/words";
import { judge, judgeApp } from "./judge";
import { loadTruth, openReader, prepare } from "./load";
import { ownerOf, paths } from "./owner";

const args = process.argv.slice(2), at = args.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : args[at + 1].split("/").map(Number), [files, cut, cache, to, ...dirs] = args.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
const reader = openReader(files), b = readFileSync(cut), cutter = makeCutter(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)!, text = readText(COPY_LINES), out: string[] = [];
const photos = dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => `${d}/${f.replace(/json$/, "jpg")}`)).filter((_, i) => i % parts === part - 1);
for (const f of photos) {
  const r = await prepare(f, reader, files.split("/").pop()!, cache);
  if (!r) continue;
  const truth = loadTruth(f), look = (q: Pieces) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), { pieces: p, alignment: a } = cutAnew(r.p, align(r.p, text, r.g, r.pen, r.size, r.look), text, cutter, look, r.pen, r.size);
  const ready = { ...r, p }, j = judge(ready, a, truth), app = judgeApp(r.sheet, ready, a, text, j.right, j.chars), ways = paths(truth, r.toPhoto), o = ownerOf(p, ways, r.pen), owner = new Map(a.matches.flatMap((m) => m.pieces.map((q) => [q, m] as const)));
  for (const word of app.bad.trim().split(" ").filter(Boolean)) {
    const ch = word[0];
    truth.letters.forEach((t, l) => {
      if (t.ch !== ch) return;
      const steps = o.under[l].flatMap((u) => [...u]), none = steps.filter((q) => !q).length / Math.max(1, steps.length), share = new Map<string, number>();
      for (const q of steps) if (q) {
        const m = owner.get(q), k = !m ? "free" : m.ch === ch ? "own" : `${m.ch} row ${m.line}`;
        share.set(k, (share.get(k) ?? 0) + 1 / steps.length);
      }
      const own = a.matches.find((m) => m.ch === ch && share.has("own") && m.pieces.some((q) => o.on[l].has(q))), ink = own ? own.pieces.reduce((s, q) => s + o.size[q], 0) : 0, mine = own ? own.pieces.reduce((s, q) => s + (o.on[l].get(q) ?? 0), 0) : 0, box = own && boxOf(p, own.pieces);
      out.push([f.split("/").slice(-2).join("/"), truth.writer, word, a.matches.some((m) => m.ch === ch) ? "found" : "missing", `lost ${none.toFixed(2)}`, ...[...share].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${k} ${v.toFixed(2)}`), own ? `foreign ink ${(1 - mine / Math.max(1, ink)).toFixed(2)}` : "", box ? `${box.x1 - box.x0}x${box.y1 - box.y0}` : ""].join("\t"));
    });
  }
}
writeFileSync(to, out.join("\n") + (out.length ? "\n" : ""));
