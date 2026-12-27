// Judges only the finding of rows: how many letters end up in a row they were not written in?
// node tools/run.mjs tools/photo/rows.ts PHOTO_DIRS CACHE_DIR [--part 1/3] [name-prefix ...]   (empty CACHE_DIR/frames after a change to frame, ink or paper)
import { readdirSync } from "node:fs";
import { cutPieces } from "@/lib/photo/pieces";
import { apply } from "@/lib/photo/raster";
import { loadTruth, page } from "./load";

const [dirs, cache, ...rest] = process.argv.slice(2), at = rest.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : rest[at + 1].split("/").map(Number), names = rest.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
const files = dirs.split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".jpg")).map((f) => `${d}/${f}`)).filter((f) => !names.length || names.some((n) => f.split("/").pop()!.startsWith(n))).filter((_, i) => i % parts === part - 1);
for (const f of files) {
  const truth = loadTruth(f), k = await page(f, cache);
  if (!k) continue;
  const p = cutPieces(k.on, k.ink, k.size, k.pen, undefined, k.full);
  const middle = p.list.map((q) => apply(k.toPhoto, (q.x0 + q.x1 + 1) / 2, (q.y0 + q.y1 + 1) / 2)), grow = truth.xhPixels * 0.12;
  // A new row starts where the pen went back to the left.
  let row = 0, before = -Infinity;
  const found = truth.letters.map((l) => {
    const x = Math.min(...l.strokes.flatMap((s) => s.map((q) => q[0])));
    if (x < before - 1.2 * truth.xh) row++;
    before = x;
    const votes = new Map<number, number>();
    p.list.forEach((q, i) => {
      const [X, Y] = middle[i];
      if (X > l.box[0] - grow && X < l.box[0] + l.box[2] + grow && Y > l.box[1] - grow && Y < l.box[1] + l.box[3] + grow) votes.set(q.line, (votes.get(q.line) ?? 0) + q.size);
    });
    return { ch: l.ch, row, line: [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? -1 };
  });
  const usual = Array.from({ length: row + 1 }, (_, r) => {
    const n = new Map<number, number>();
    for (const q of found) if (q.row === r && q.line >= 0) n.set(q.line, (n.get(q.line) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
  });
  // Two rows taken for one: the smaller one counts as lost.
  const lost = usual.map(([line, n], r) => usual.some(([l, m], s) => s !== r && l === line && (m > n || (m === n && s < r))));
  const off = found.filter((q) => q.line !== usual[q.row][0] || lost[q.row]);
  console.log(["ROWS", f.split("/").pop(), row + 1, p.lines, off.length, found.length, off.map((q) => q.ch).join("")].join("\t"));
}
