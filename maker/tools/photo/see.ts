// Draws what the app takes for writing: the first look at the whole photo (the pieces it keeps in black) and the straightened page after it.
// node tools/run.mjs tools/photo/see.ts OUT_DIR PHOTO.jpg [PHOTO.jpg ...]
import sharp from "sharp";
import { cutPieces } from "@/lib/photo/pieces";
import { firstLook, makeFrame } from "@/lib/photo/frame";
import { mapF } from "@/lib/photo/raster";
import { loadPhoto } from "./load";
import { saveMap } from "./look";

const [out, ...photos] = process.argv.slice(2), n = (v: number, d = 3) => +v.toFixed(d);
for (const photo of photos) {
  const { data, w, h } = await loadPhoto(photo), look = firstLook(data, w, h), name = photo.split("/").pop()!.replace(/\.\w+$/, ""), { low, first, rough } = look;
  const seen = mapF(low.w, low.h);
  if (rough) {
    const kept = new Set(rough.list.map((b) => b.id));
    for (let i = 0; i < seen.d.length; i++) seen.d[i] = kept.has(rough.label[i]) ? 1 : Math.min(0.4, first.ink.d[i] * 1.5);
  }
  await saveMap(`${out}/${name}-first.png`, seen);
  const f = makeFrame(data, w, h, look), heights = rough?.list.map((b) => b.y1 - b.y0 + 1).sort((a, b) => a - b) ?? [];
  if (!f) {
    console.log(name, `${w}x${h}`, "nothing found");
    continue;
  }
  await saveMap(`${out}/${name}-ink.png`, f.ink, f.full * 1.3);
  await saveMap(`${out}/${name}-on.png`, f.on);
  const p = cutPieces(f.on, f.ink, f.size, f.pen, undefined, f.full, Number(process.env.LINES ?? 0));
  // Each written line in its own colour, with the middle of the line; neighbouring pieces a little lighter and darker.
  const o = Buffer.alloc(p.w * p.h * 3, 255), col = [[220, 40, 40], [30, 110, 230], [20, 150, 60], [200, 120, 0], [150, 40, 200], [0, 150, 160]];
  for (let i = 0; i < p.map.length; i++) if (p.map[i]) o.set(col[p.list[p.map[i] - 1].line % 6].map((v) => Math.min(255, v + (p.map[i] % 2 ? 45 : 0))), i * 3);
  p.middles.forEach((m, k) => {
    for (let x = 0; x < p.w; x++) if (x % 8 < 4) {
      const y = Math.round(m(x));
      if (y >= 0 && y < p.h && !p.map[y * p.w + x]) o.set(col[k % 6], (y * p.w + x) * 3);
    }
  });
  await sharp(o, { raw: { width: p.w, height: p.h, channels: 3 } }).png().toFile(`${out}/${name}-lines.png`);
  console.log(name, `${w}x${h}`, "corners", !!look.paper.corners, "| first look: noise", n(first.noise), "pen", n(rough!.pen, 1), "pieces", heights.length, "height", heights[heights.length >> 1], "| frame", `${f.ink.w}x${f.ink.h}`, "size", n(f.size, 1), "pen", n(f.pen, 1), "full", n(f.full), "noise", n(f.noise), "| lines", p.lines, "pieces", p.list.length);
}
