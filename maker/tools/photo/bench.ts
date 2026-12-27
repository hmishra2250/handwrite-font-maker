// Reads test photos and compares with the truth: which letters were found, and is each one whole and nothing but itself?
// node tools/run.mjs tools/photo/bench.ts PHOTO_DIR [--draw OUT_DIR] [--part 1/3] [--reader FILE] [--cache DIR] [--short 1] name-prefix ...
import { readdirSync } from "node:fs";
import sharp from "sharp";
import { align, boxOf, readText } from "@/lib/photo/align";
import { COPY_LINES } from "@/lib/lines";
import { judge } from "./judge";
import { loadTruth, openReader, OURS, prepare } from "./load";

const opt = (n: string) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : ""), draw = opt("draw"), [part, parts] = (opt("part") || "1/1").split("/").map(Number);
const dir = process.argv[2], names = process.argv.slice(3).filter((a, i, all) => !a.startsWith("--") && !all[i - 1]?.startsWith("--"));
const reader = openReader(opt("reader") || OURS), text = readText(COPY_LINES);
const files = readdirSync(dir).filter((f) => f.endsWith(".jpg") && (!names.length || names.some((n) => f.startsWith(n)))).filter((_, i) => i % parts === part - 1);
const sum = { whole: 0, letters: 0, right: 0, chars: 0, got: 0, bad: 0, flagged: 0, wrongSeen: 0 };
for (const f of files) {
  const truth = loadTruth(`${dir}/${f}`), ready = await prepare(`${dir}/${f}`, reader, (opt("reader") || "app").split("/").pop()!, opt("cache"));
  if (!ready) {
    console.log(f, "NO WRITING FOUND");
    continue;
  }
  const { p, g, pen, size, toPhoto } = ready, t0 = process.cpuUsage().user, a = align(p, text, g, pen, size, ready.look), clock = [...ready.ms, (process.cpuUsage().user - t0) / 1000];
  const { right, missed, whole, got, bad, seen, flagged, chars } = judge(ready, a, truth);
  const letters = truth.letters.length;
  sum.whole += whole, sum.letters += letters, sum.right += letters - missed.length, sum.chars += chars.size, sum.got += got, sum.bad += seen, sum.flagged += flagged;
  if (!opt("short") || got < chars.size) console.log(`${f.padEnd(16)} ${truth.paper} ${truth.pen} ${truth.writer} | letters ${letters - missed.length}/${letters}, could be ${whole} | font ${got}/${chars.size} wrong ${bad || "-"} asks about ${flagged} | cost ${a.cost.toFixed(2)} pieces ${p.list.length} runs ${g.count} lines ${p.lines} lean ${p.lean.toFixed(2)} | ms ${clock.map((c) => Math.round(c)).join(" ")}`);
  if (draw) {
    const o = Buffer.alloc(p.w * p.h * 3, 255), col = [[220, 40, 40], [40, 120, 220], [20, 150, 60], [190, 110, 0], [140, 40, 190], [0, 150, 150]], who = new Int32Array(p.list.length + 1).fill(-1);
    a.matches.forEach((m, i) => m.pieces.forEach((q) => (who[q] = i)));
    for (let i = 0; i < p.map.length; i++) if (p.map[i]) o.set(who[p.map[i]] < 0 ? [190, 190, 190] : col[who[p.map[i]] % 6], i * 3);
    const esc = (c: string) => c.replace(/&/g, "&amp;").replace(/</g, "&lt;"), tags = a.matches.map((m, i) => {
      const b = boxOf(p, m.pieces);
      return `<text x="${b.x0}" y="${b.y0 - 3}" font-size="20" font-family="Menlo" fill="${right[i] ? "#777" : "#f0f"}" font-weight="${right[i] ? 400 : 900}">${esc(m.ch)}</text>`;
    });
    await sharp(o, { raw: { width: p.w, height: p.h, channels: 3 } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${p.w}" height="${p.h}">${tags.join("")}</svg>`) }]).png().toFile(`${draw}/${f.replace(".jpg", "-a.png")}`);
  }
}
console.log(`ALL letters ${((100 * sum.right) / sum.letters).toFixed(1)}% of a possible ${((100 * sum.whole) / sum.letters).toFixed(1)}%, characters in the font right ${((100 * sum.got) / sum.chars).toFixed(1)}%, wrong without a warning ${((100 * sum.bad) / sum.chars).toFixed(1)}%, asked about ${((100 * sum.flagged) / sum.chars).toFixed(1)}%`);
