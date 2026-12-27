// Real photos of a known text: how well does the matching go, without any recorded truth?
// node tools/run.mjs tools/photo/real.ts PHOTO_DIR TEXT_FILE CACHE_DIR READER_FILE [--part 1/4] [--every 10] [--draw OUT_DIR]
import { readdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import { align, boxOf, fitOf, readText } from "@/lib/photo/align";
import { makeReader } from "@/lib/photo/reader";
import { prepare } from "./load";

const [dir, textFile, cache, file] = process.argv.slice(2), opt = (n: string, or: string) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : or);
const [a, b] = opt("part", "1/1").split("/").map(Number), every = Number(opt("every", "1")), draw = opt("draw", "");
const bytes = readFileSync(file), reader = makeReader(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer), text = readText(readFileSync(textFile, "utf8").trim().split("\n")), name = file.split("/").pop()!, n = text.chars.length;
for (const f of readdirSync(dir).filter((x) => x.endsWith(".jpg")).sort().filter((_, i) => i % every === 0).filter((_, i) => i % b === a - 1)) {
  const r = await prepare(`${dir}/${f}`, reader, name, cache);
  if (!r) {
    console.log(["REAL", f, "nothing"].join("\t"));
    continue;
  }
  const t0 = process.cpuUsage().user, m = align(r.p, text, r.g, r.pen, r.size, r.look), ms = (process.cpuUsage().user - t0) / 1000, sure = m.matches.map((q) => q.chance * (0.4 + 0.6 * q.place)).sort((p, q) => p - q);
  console.log(["REAL", f, `${m.matches.length}/${n}`, `fit ${fitOf(r.p, m).toFixed(2)}`, `sure ${sure[sure.length >> 1]?.toFixed(2)}`, `believed ${(m.matches.filter((q) => q.belief >= 0.9).length / n).toFixed(2)}`, `lines ${r.p.lines}`, `pieces ${r.p.list.length}`, `size ${r.size.toFixed(0)} pen ${r.pen.toFixed(1)}`, `${Math.round(ms)} ms`].join("\t"));
  if (!draw) continue;
  const { p } = r, o = Buffer.alloc(p.w * p.h * 3, 255), col = [[220, 40, 40], [40, 120, 220], [20, 150, 60], [190, 110, 0], [140, 40, 190], [0, 150, 150]], who = new Int32Array(p.list.length + 1).fill(-1);
  m.matches.forEach((q, i) => q.pieces.forEach((k) => (who[k] = i)));
  for (let i = 0; i < p.map.length; i++) if (p.map[i]) o.set(who[p.map[i]] < 0 ? [185, 185, 185] : col[who[p.map[i]] % 6], i * 3);
  const tags = m.matches.map((q) => {
    const k = boxOf(p, q.pieces), s = q.belief;
    return `<text x="${(k.x0 + k.x1) / 2}" y="${k.y0 - 4}" text-anchor="middle" font-size="24" font-family="Menlo" fill="${s >= 0.9 ? "#444" : s > 0.6 ? "#c60" : "#f0f"}" font-weight="${s >= 0.9 ? 400 : 900}">${q.ch.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
  });
  // sharp shrinks before it lays one picture over another, so this takes two steps.
  const full = await sharp(o, { raw: { width: p.w, height: p.h, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}">${tags.join("")}</svg>`) }]).png().toBuffer();
  await sharp(full).resize(1500, null, { withoutEnlargement: true }).jpeg({ quality: 85 }).toFile(`${draw}/${f.replace(".jpg", "-a.jpg")}`);
}
