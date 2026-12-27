// Which letters come out wrong, and why. Counts them and draws them: red is the ink the letter got, grey other ink, blue the way the pen went.
// node tools/run.mjs tools/photo/wrong.ts READER.bin CUTTER.bin|- CACHE_DIR OUT.png|OUT.svg PHOTO_DIR...
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { COPY_LINES } from "@/lib/lines";
import { align, lookWith, readText } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import { makeReader } from "@/lib/photo/reader";
import { cutAnew } from "@/lib/photo/words";
import { loadTruth, prepare } from "./load";
import { holds, isRight, ownerOf, paths } from "./owner";

const open = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}, [file, cut, cache, out, ...dirs] = process.argv.slice(2), reader = makeReader(open(file)), cutter = cut === "-" ? null : makeCutter(open(cut)), text = readText(COPY_LINES);
type Kind = "ink lost" | "part missing" | "too much" | "both" | "elsewhere" | "not found";
const count: Record<string, number> = { letters: 0, right: 0 }, of: Record<string, Record<string, number>> = {}, tiles: { kind: Kind; svg: string; key: number }[] = [], SIDE = 96, safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
for (const f of dirs.flatMap((d) => readdirSync(d).filter((x) => x.endsWith(".json")).map((x) => `${d}/${x.replace(/json$/, "jpg")}`))) {
  const r = await prepare(f, reader, file.split("/").pop()!, cache);
  if (!r) continue;
  const first = align(r.p, text, r.g, r.pen, r.size, r.look), { pieces: p, alignment: a } = cutter ? cutAnew(r.p, first, text, cutter, (q) => (q === r.p ? r.look : lookWith(q, reader, r.pen, r.size)), r.pen, r.size) : { pieces: r.p, alignment: first };
  const truth = loadTruth(f), ways = paths(truth, r.toPhoto), o = ownerOf(p, ways, r.pen), taken = new Set<number>(), rest: number[] = [];
  truth.letters.forEach((t, l) => {
    count.letters++;
    const i = a.matches.findIndex((m, i) => m.ch === t.ch && !taken.has(i) && isRight(holds(o, p, l, m.pieces)));
    if (i >= 0) taken.add(i), count.right++;
    else rest.push(l);
  });
  for (const l of rest) {
    const { ch } = truth.letters[l], steps = o.under[l].reduce((s, x) => s + x.length, 0), gone = o.under[l].reduce((s, x) => s + x.filter((v) => !v).length, 0) / steps, all = a.matches.map((m, i) => ({ m, i, h: holds(o, p, l, m.pieces) })), best = all.filter(({ m, i }) => m.ch === ch && !taken.has(i)).sort((x, y) => y.h.all - x.h.all)[0], short = best && (best.h.all < 0.86 || best.h.least < 0.55), foreign = best && (best.h.extra > 0.2 || best.h.stray > 0.04);
    const kind: Kind = gone > 0.12 ? "ink lost" : best?.h.all > 0.4 ? (short && foreign ? "both" : short ? "part missing" : "too much") : all.some(({ m, h }) => m.ch !== ch && h.all > 0.5) ? "elsewhere" : "not found";
    count[kind] = (count[kind] ?? 0) + 1;
    (of[kind] ??= {})[ch] = (of[kind][ch] ?? 0) + 1;
    const q = ways[l].flat(), xs = q.map((v) => v[0]), ys = q.map((v) => v[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, half = Math.max(r.size * 0.95, 0.62 * Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))), k = SIDE / 2 / half, mine = new Set(best?.h.all > 0.05 ? best.m.pieces : []), n = Math.ceil(2 * half);
    let red = "", grey = "";
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const x = Math.floor(cx - half) + u, y = Math.floor(cy - half) + v, id = x >= 0 && y >= 0 && x < p.w && y < p.h ? p.map[y * p.w + x] : 0;
      if (id) mine.has(id) ? (red += `M${u} ${v}h1v1h-1z`) : (grey += `M${u} ${v}h1v1h-1z`);
    }
    const line = ways[l].map((s) => "M" + s.map(([x, y]) => `${(x - Math.floor(cx - half)).toFixed(1)} ${(y - Math.floor(cy - half)).toFixed(1)}`).join("L")).join("");
    const label = best ? `${ch} ${best.h.all.toFixed(2)} ${best.h.least.toFixed(2)} +${Math.min(9, best.h.extra).toFixed(2)} ${Math.min(9, best.h.stray).toFixed(2)}` : `${ch}`;
    tiles.push({ kind, key: best?.h.all ?? 0, svg: `<g transform="scale(${k})"><path d="${grey}" fill="#c4c4c4"/><path d="${red}" fill="#e05050"/><path d="${line}" fill="none" stroke="#1040d0" stroke-width="${1.2 / k}"/></g><text x="2" y="${SIDE + 10}" font-size="9" font-family="Helvetica" fill="#222">${safe(label)}</text><text x="2" y="${SIDE + 20}" font-size="8" font-family="Helvetica" fill="#777">${f.split("/").pop()!.replace(".jpg", "")}${best ? ` belief ${best.m.chance.toFixed(2)}` : ""}</text>` });
  }
}
console.log(JSON.stringify(count));
for (const [k, v] of Object.entries(of)) console.log(k.padEnd(13), Object.entries(v).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c}${n}`).join(" "));
const order: Kind[] = ["too much", "part missing", "both", "elsewhere", "not found", "ink lost"], across = 18, W = SIDE + 8, H = SIDE + 28, body: string[] = [];
let y = 0;
for (const kind of order) {
  const mine = tiles.filter((t) => t.kind === kind).sort((a, b) => b.key - a.key).slice(0, 126);
  if (!mine.length) continue;
  body.push(`<text x="4" y="${y + 18}" font-size="15" font-family="Helvetica" font-weight="bold">${kind}, ${tiles.filter((t) => t.kind === kind).length}</text>`), (y += 26);
  mine.forEach((t, i) => body.push(`<svg x="${(i % across) * W + 4}" y="${y + Math.floor(i / across) * H}" width="${SIDE}" height="${SIDE + 22}"><rect width="${SIDE}" height="${SIDE}" fill="#fafafa"/>${t.svg}</svg>`));
  y += Math.ceil(mine.length / across) * H + 6;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${across * W + 8}" height="${y}"><rect width="100%" height="100%" fill="#fff"/>${body.join("")}</svg>`;
if (out.endsWith(".svg")) writeFileSync(out, svg);
else await (await import("sharp")).default(Buffer.from(svg), { unlimited: true }).png().toFile(out);
