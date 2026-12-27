// Draws the letters found on a photo, each in a colour of its own with its name above, before and after the cutting network.
// node tools/run.mjs tools/photo/draw.ts READER.bin CUTTER.bin OUT_DIR PHOTO...     letters the network changed get a grey frame, those it found a green one
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { COPY_LINES } from "@/lib/lines";
import { align, boxOf, guess, lookWith, readText, type Match } from "@/lib/photo/align";
import { makeCutter } from "@/lib/photo/cut";
import { makeFrame } from "@/lib/photo/frame";
import { cutPieces, type Pieces } from "@/lib/photo/pieces";
import { makeReader } from "@/lib/photo/reader";
import { cutAnew } from "@/lib/photo/words";
import { loadPhoto } from "./load";

const open = (f: string) => {
  const b = readFileSync(f);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer;
}, [r, c, out, ...photos] = process.argv.slice(2), reader = makeReader(open(r)), cutter = makeCutter(open(c))!, text = readText(COPY_LINES);
const COLOURS = ["#c2185b", "#1565c0", "#2e7d32", "#ef6c00", "#6a1b9a", "#00838f"].map((s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)));
const safe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

async function draw(p: Pieces, matches: Match[], framed: Map<number, string>, file: string) {
  const px = Buffer.alloc(p.w * p.h * 3, 255), of = p.list.map((): number[] => []);
  matches.forEach((m, i) => m.pieces.forEach((q) => of[q - 1].push(i)));
  for (let i = 0; i < p.map.length; i++) {
    const v = p.map[i];
    if (!v) continue;
    const who = of[v - 1], c = who.length ? COLOURS[who[(((i / p.w) | 0) + (i % p.w)) % who.length] % COLOURS.length] : [190, 190, 190];
    px[i * 3] = c[0], (px[i * 3 + 1] = c[1]), (px[i * 3 + 2] = c[2]);
  }
  const marks = matches.map((m, i) => {
    const b = boxOf(p, m.pieces), bad = m.chance < 0.3;
    return `<text x="${(b.x0 + b.x1) / 2}" y="${Math.max(16, b.y0 - 5)}" font-size="19" text-anchor="middle" font-family="Helvetica" fill="${bad ? "#d00000" : "#555"}">${safe(m.ch)}</text>` + (framed.has(i) ? `<rect x="${b.x0 - 3}" y="${b.y0 - 3}" width="${b.x1 - b.x0 + 7}" height="${b.y1 - b.y0 + 7}" fill="none" stroke="${framed.get(i)}" stroke-width="1.5"/>` : "");
  }).join("");
  await sharp(px, { raw: { width: p.w, height: p.h, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}">${marks}</svg>`) }]).png().toFile(file);
}
for (const f of photos) {
  const { data, w, h } = await loadPhoto(f), frame = makeFrame(data, w, h)!, p = cutPieces(frame.on, frame.ink, frame.size, frame.pen, undefined, frame.full), look = (q: Pieces) => lookWith(q, reader, frame.pen, frame.size);
  const a = align(p, text, guess(p, reader, frame.pen, frame.size), frame.pen, frame.size, look(p)), t = performance.now(), { pieces, alignment } = cutAnew(p, a, text, cutter, look, frame.pen, frame.size), ms = performance.now() - t;
  const old = new Map(a.matches.map((m) => [m.at, m.chance])), changed = new Map(alignment.matches.flatMap((m, i): [number, string][] => (!old.has(m.at) ? [[i, "#00a040"]] : old.get(m.at) !== m.chance ? [[i, "#999"]] : []))), found = alignment.matches.length - a.matches.length, name = `${out}/${f.split("/").pop()!.replace(/\.\w+$/, "")}`;
  await draw(p, a.matches, new Map(), `${name}-before.png`);
  await draw(pieces, alignment.matches, changed, `${name}-after.png`);
  console.log(f.split("/").pop(), `${a.matches.length} of ${text.chars.length} letters, ${changed.size - found} cut anew, ${found} found, ${Math.round(ms)} ms, pieces ${p.list.length} to ${pieces.list.length}`);
}
