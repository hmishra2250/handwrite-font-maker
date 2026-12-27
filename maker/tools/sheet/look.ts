// Draws the traced letters over the flattened page, to see what the reader saw.
// node tools/run.mjs tools/sheet/look.ts PHOTO OUT.png [left top width height in mm] [zoom]
import sharp from "sharp";
import { bounds } from "@/lib/pen/geom";
import { readSheet } from "@/lib/sheet/read";
import { loadPhoto } from "../photo/load";

const [photo, out, ...rest] = process.argv.slice(2), [x = -5, y = -5, w = 196, h = 265, zoom = 1] = rest.map(Number), { data, w: W, h: H } = await loadPhoto(photo), read = readSheet(data, W, H);
if (!read.ok) throw Error(read.why);
const { picture } = read, area = { left: Math.round((x + 5) * 10), top: Math.round((y + 5) * 10), width: Math.round(w * 10), height: Math.round(h * 10) };
const lines = read.letters.map(({ ink, from }) => {
  const b = bounds(ink), f = from!.box, k = Math.max(f.h, f.w) / Math.max(b.h, b.w);
  return ink.map((r) => `M${r.map(([u, v]) => `${((f.x + (u - b.x) * k - area.left) * zoom).toFixed(1)} ${((f.y + (b.y + b.h - v) * k - area.top) * zoom).toFixed(1)}`).join("L")}Z`).join("");
}).join("");
const base = await sharp(picture.rgba, { raw: { width: picture.w, height: picture.h, channels: 4 } }).extract(area).resize(area.width * zoom, area.height * zoom, { kernel: "nearest" }).png().toBuffer();
await sharp(base).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${area.width * zoom}" height="${area.height * zoom}"><path d="${lines}" fill="none" stroke="#f02" stroke-width="1"/></svg>`) }]).png().toFile(out);
