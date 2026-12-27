// How well can the line people write on be told? Every letter's foot is guessed from the other letters of its row, with a straight line and with lines that may bend.
// node tools/run.mjs tools/photo/feet.ts READER MANIFEST.jsonl PICTURE_DIR [--part 1/4]     Prints the usual and the large errors in heights of a small x.
import { readFileSync } from "node:fs";
import { align, boxOf, guess, lookWith, readText } from "@/lib/photo/align";
import { CLASSES } from "@/lib/photo/classes";
import { makeFrame } from "@/lib/photo/frame";
import { HEIGHTS } from "@/lib/photo/heights";
import { cutPieces } from "@/lib/photo/pieces";
import { loadPhoto, openReader } from "./load";

const args = process.argv.slice(2), at = args.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : args.splice(at, 2)[1].split("/").map(Number), [r, manifest, dir] = args, reader = openReader(r), index = new Map(CLASSES.map((c, i) => [c, i]));
type Foot = { x: number; y: number; w: number };
/** Weighted least squares with powers of x up to `bend`; `stiff` holds each power back, x in heights of a small x. Far-off letters count little. */
function fit(feet: Foot[], stiff: number[]): (x: number) => number {
  const n = stiff.length, cx = feet.reduce((s, f) => s + f.x, 0) / feet.length, mid = [...feet].sort((a, b) => a.y - b.y)[feet.length >> 1].y;
  let c = [mid, ...Array(n - 1).fill(0)];
  const say = (x: number) => c.reduce((s, v, k) => s + v * (x - cx) ** k, 0);
  for (let round = 0; round < 8; round++) {
    const M = Array.from({ length: n }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === j ? stiff[i] : 0)));
    for (const f of feet) {
      const w = f.w / (1 + ((f.y - say(f.x)) / 0.16) ** 2), u = Array.from({ length: n }, (_, k) => (f.x - cx) ** k);
      for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += w * u[i] * u[j]; M[i][n] += w * u[i] * f.y; }
    }
    for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (k !== i) { const q = M[k][i] / M[i][i]; for (let j = i; j <= n; j++) M[k][j] -= q * M[i][j]; }
    c = M.map((m, i) => m[n] / m[i]);
  }
  return say;
}
const LINE = [1e-6, 60], TRIES: Record<string, number[]> = { straight: LINE };
for (const q of [3e3, 1e4, 3e4, 1e5, 3e5]) TRIES[`bends ${q}`] = [...LINE, q];
for (const [q, k] of [[1e4, 1e6], [3e4, 3e6], [3e4, 1e7]]) TRIES[`twice ${q} ${k}`] = [...LINE, q, k];
for (const line of readFileSync(manifest, "utf8").trim().split("\n").filter((_, i) => i % parts === part - 1)) {
  const { file, text: lines } = JSON.parse(line) as { file: string; text: string[] }, { data, w, h } = await loadPhoto(`${dir}/${file}`), f = makeFrame(data, w, h);
  if (!f) continue;
  const p = cutPieces(f.on, f.ink, f.size, f.pen, undefined, f.full), a = align(p, readText(lines), guess(p, reader, f.pen, f.size), f.pen, f.size, lookWith(p, reader, f.pen, f.size));
  a.lines.forEach((l, row) => {
    if (!l.sure) return;
    const feet = a.matches.filter((m) => m.line === row && m.chance > 0.35 && index.has(m.ch)).map((m) => { const b = boxOf(p, m.pieces), [, bottom, , , sb] = HEIGHTS[index.get(m.ch)!]; return { x: (b.x0 + b.x1) / 2 / l.xHeight, y: b.y1 / l.xHeight + bottom, w: 0.14 / (sb + 0.02), sb }; });
    if (feet.length < 12) return;
    for (const [name, stiff] of Object.entries(TRIES)) {
      // The word a letter stands in goes too, five letters to each side: that is how far a wrong row end reaches.
      const off = feet.flatMap((q, i) => (q.sb > 0.12 ? [] : [Math.abs(fit(feet.filter((_, k) => Math.abs(k - i) > 2), stiff)(q.x) - q.y)]));
      console.log(["FOOT", name, file, row, off.map((v) => v.toFixed(3)).join(" ")].join("\t"));
    }
  });
}
