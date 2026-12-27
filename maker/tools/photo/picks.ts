// Real photos have no recorded truth, so this draws what the app would put into the font: one row for each photo, one letter for each character. A person counts the wrong ones.
// node tools/run.mjs tools/photo/picks.ts READER.bin CUTTER.bin MANIFEST.jsonl PICTURE_DIR OUT.json [--part 1/4] [--every 9] [--from 0] [--first 3: as if only the first lines had been typed]    then: ... picks.ts --draw OUT.svg OUT.json...
// Yellow: the app asks about it. Grey: not found.
// ... picks.ts --differ OUT.svg --key KEY.json A.json B.json    only the letters that two readers or cutters chose differently and that do not look alike (--alike 0.9), side by side in random order, so that a person can judge without knowing whose is whose. A.json may be several files with commas between.
import { readFileSync, writeFileSync } from "node:fs";
import { alike, choose } from "@/lib/glyphs/choose";
import { measure } from "@/lib/glyphs/measure";
import { lookWith, readText } from "@/lib/photo/align";
import { attempt } from "@/lib/photo/attempt";
import { makeCutter } from "@/lib/photo/cut";
import { firstLook } from "@/lib/photo/frame";
import type { Pieces } from "@/lib/photo/pieces";
import { trace } from "@/lib/photo/trace";
import { cutAnew } from "@/lib/photo/words";
import { doubtful } from "@/lib/studio/cells";
import { DEFAULTS, type Vec } from "@/lib/types";
import { loadPhoto, openReader } from "./load";

type Row = { file: string; note: string; found: number; of: number; picks: { ch: string; rings: Vec[][]; sure: number; asks: boolean; ways: number }[] };
const args = process.argv.slice(2), opt = (n: string, or: string) => (args.includes(`--${n}`) ? args.splice(args.indexOf(`--${n}`), 2)[1] : or), safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const drawing = opt("draw", ""), differ = opt("differ", "");
/** A letter as a path that fits into a box, all of a page to one scale. */
const path = (rings: Vec[][], k: number, W: number, H: number) => {
  const at = rings.flat(), s = Math.min(k, (W - 4) / Math.max(1, ...at.map((q) => q[0])));
  return `<path transform="translate(2 ${H * 0.7}) scale(${s} ${-s})" d="${rings.map((t) => "M" + t.map(([u, v]) => `${u.toFixed(0)} ${v.toFixed(0)}`).join("L") + "z").join("")}"/>`;
};
if (differ) {
  const key = opt("key", ""), limit = Number(opt("alike", "0.9")), [a, b] = args.map((g) => new Map(g.split(",").flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as Row[]).map((r) => [r.file, r]))), W = 58, H = 74, across = 12, tiles: string[] = [], keys: object[] = [];
  let state = 7, same = 0, near = 0;
  for (const [file, r] of a) for (const p of r.picks) {
    const q = b.get(file)?.picks.find((o) => o.ch === p.ch);
    if (!q) continue;
    // Nearly the same place, height and width: the same letter, cut a hair differently.
    const box = (o: typeof p) => { const t = o.rings.flat(); return t.length ? [Math.max(...t.map((v) => v[0])), Math.max(...t.map((v) => v[1])), Math.min(...t.map((v) => v[1]))] : [0, 0, 0]; }, [u, v] = [box(p), box(q)];
    if (p.rings.length === q.rings.length && u.every((n, i) => Math.abs(n - v[i]) < 25)) { same++; continue; }
    const seen = (o: typeof p) => measure({ id: "", ch: p.ch, source: "photo", sure: 1, ink: o.rings });
    if (p.rings.length && q.rings.length && alike(seen(p), seen(q)) > limit) { near++; continue; }
    state = (state * 16807) % 2147483647;
    const flip = state % 2 === 1, two = flip ? [q, p] : [p, q], n = keys.length;
    keys.push({ n, file, ch: p.ch, left: flip ? "B" : "A", asks: { A: p.asks, B: q.asks }, none: { A: !p.rings.length, B: !q.rings.length } });
    tiles.push(`<g transform="translate(${(n % across) * (2 * W + 10)} ${Math.floor(n / across) * (H + 16)})"><text x="2" y="10" font-size="10" fill="#a00">${n} ${safe(p.ch)}</text>${two.map((o, i) => `<g transform="translate(${i * W} 13)"><rect width="${W - 2}" height="${H - 2}" fill="${o.rings.length ? "#f6f6f6" : "#ccc"}"/>${o.rings.length ? path(o.rings, 0.045, W, H) : ""}</g>`).join("")}</g>`);
  }
  writeFileSync(differ, `<svg xmlns="http://www.w3.org/2000/svg" width="${across * (2 * W + 10)}" height="${Math.ceil(tiles.length / across) * (H + 16)}" font-family="Helvetica"><rect width="100%" height="100%" fill="#fff"/>${tiles.join("")}</svg>`);
  if (key) writeFileSync(key, JSON.stringify(keys));
  console.log(a.size, "photos", same, "characters the same,", near, "alike,", keys.length, "different");
} else if (drawing) {
  const rows = args.flatMap((f) => JSON.parse(readFileSync(f, "utf8")) as Row[]).sort((a, b) => (a.file < b.file ? -1 : 1)), chars = [...new Set(rows.flatMap((r) => r.picks.map((p) => p.ch)))].sort((a, b) => a.localeCompare(b)), W = 40, H = 62, LEFT = 118, body: string[] = [];
  rows.forEach((r, y) => {
    const small = r.picks.filter((p) => "acemnorsuvwxz".includes(p.ch) && p.rings.length).map((p) => Math.max(...p.rings.flat().map((q) => q[1]))).sort((a, b) => a - b), k = 17 / (small[small.length >> 1] || 450);
    body.push(`<text x="4" y="${y * H + 24}" font-size="11">${r.file}</text><text x="4" y="${y * H + 38}" font-size="9" fill="#777">${safe(r.note)}</text><path d="M0 ${y * H}H${LEFT + W * chars.length}" stroke="#ddd"/>`);
    chars.forEach((ch, x) => {
      const p = r.picks.find((q) => q.ch === ch), X = LEFT + x * W;
      if (!p) return;
      const at = p.rings.flat(), wide = at.length ? Math.max(...at.map((q) => q[0])) : 0, s = Math.min(k, (W - 4) / Math.max(1, wide));
      body.push(`<rect x="${X}" y="${y * H + 1}" width="${W - 1}" height="${H - 2}" fill="${!p.rings.length ? "#ccc" : p.asks ? "#ffe9a0" : "#fafafa"}"/><text x="${X + 2}" y="${y * H + 10}" font-size="9" fill="#a00">${safe(ch)}</text><path transform="translate(${X + 2} ${y * H + 45}) scale(${s} ${-s})" d="${p.rings.map((t) => "M" + t.map(([u, v]) => `${u.toFixed(0)} ${v.toFixed(0)}`).join("L") + "z").join("")}"/>`);
    });
  });
  writeFileSync(drawing, `<svg xmlns="http://www.w3.org/2000/svg" width="${LEFT + W * chars.length}" height="${rows.length * H}" font-family="Helvetica"><rect width="100%" height="100%" fill="#fff"/>${body.join("")}</svg>`);
  const all = rows.flatMap((r) => r.picks);
  console.log(rows.length, "photos", all.length, "characters", all.filter((p) => !p.rings.length).length, "not found", all.filter((p) => p.asks).length, "asked about");
} else {
  const [part, parts] = opt("part", "1/1").split("/").map(Number), every = Number(opt("every", "1")), from = Number(opt("from", "0")), first = Number(opt("first", "99")), [r, c, manifest, dir, out] = args, open = (f: string) => {
    const b = readFileSync(f);
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
  }, reader = openReader(r), cutter = makeCutter(open(c))!, rows: Row[] = [];
  for (const line of readFileSync(manifest, "utf8").trim().split("\n").filter((_, i) => i % every === from).filter((_, i) => i % parts === part - 1)) {
    const { file, text: lines } = JSON.parse(line) as { file: string; text: string[] }, text = readText(lines.slice(0, first)), chars = [...new Set(text.chars.map((q) => q.ch))], t0 = process.cpuUsage().user, { data, w, h } = await loadPhoto(`${dir}/${file}`), a = attempt(data, w, h, firstLook(data, w, h), text, reader, undefined, process.env.SIZES as "rough" | "other" | undefined), f = a?.frame;
    if (!a || !f) {
      rows.push({ file, note: "refused", found: 0, of: text.chars.length, picks: chars.map((ch) => ({ ch, rings: [], sure: 0, asks: false, ways: 0 })) });
      continue;
    }
    const look = (q: Pieces) => lookWith(q, reader, f.pen, f.size), { pieces, alignment } = cutAnew(a.pieces, a.alignment, text, cutter, look, f.pen, f.size);
    const { letters } = trace(f, pieces, alignment, text, "p1", { w, h }), { writings } = choose({ v: 1, id: "", name: "", letters, settings: DEFAULTS });
    rows.push({ file, note: `${alignment.matches.length}/${text.chars.length} x ${f.size.toFixed(0)} pen ${f.pen.toFixed(1)} fit ${a.fit.toFixed(3)}`, found: alignment.matches.length, of: text.chars.length, picks: chars.map((ch) => {
      const all = writings.get(ch), l = all?.[0].letter;
      return { ch, rings: l?.ink ?? [], sure: l?.sure ?? 0, asks: !!l && doubtful(l, []), ways: all?.length ?? 0 };
    }) });
    console.log(file, rows.at(-1)!.note, "cpu s", ((process.cpuUsage().user - t0) / 1e6).toFixed(1));
  }
  writeFileSync(out, JSON.stringify(rows));
}
