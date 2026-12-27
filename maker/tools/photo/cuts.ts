// Judges only the cutting into pieces: which letters can some run of neighbouring pieces give whole, and nothing but the letter?
// No reader can do better than that. node tools/run.mjs tools/photo/cuts.ts PHOTO_DIRS CACHE_DIR [--part 1/3] [name-prefix ...]
import { readdirSync } from "node:fs";
import { MOST, WIDEST } from "@/lib/photo/align";
import { cutPieces } from "@/lib/photo/pieces";
import { loadTruth, page } from "./load";
import { holds, isRight, ownerOf, paths } from "./owner";

const [dirs, cache, ...rest] = process.argv.slice(2), at = rest.indexOf("--part"), [part, parts] = at < 0 ? [1, 1] : rest[at + 1].split("/").map(Number), names = rest.filter((a, i) => !a.startsWith("--") && (at < 0 || i !== at + 1));
const files = dirs.split(",").flatMap((d) => readdirSync(d).filter((f) => f.endsWith(".jpg")).map((f) => `${d}/${f}`)).filter((f) => !names.length || names.some((n) => f.split("/").pop()!.startsWith(n))).filter((_, i) => i % parts === part - 1);
for (const f of files) {
  const truth = loadTruth(f), k = await page(f, cache);
  if (!k) continue;
  const t0 = process.cpuUsage().user, p = cutPieces(k.on, k.ink, k.size, k.pen, undefined, k.full), ms = (process.cpuUsage().user - t0) / 1000, o = ownerOf(p, paths(truth, k.toPhoto), k.pen);
  let runs = 0;
  const from = p.list.map((a, i) => {
    let x0 = Infinity, x1 = -Infinity, n = 0;
    for (; n < MOST && p.list[i + n]?.line === a.line; n++) {
      x0 = Math.min(x0, p.list[i + n].x0), x1 = Math.max(x1, p.list[i + n].x1);
      if (x1 - x0 > WIDEST * k.size) break;
    }
    runs += n;
    return n;
  });
  const lost = truth.letters.filter((_, l) => ![...o.on[l].keys()].some((i) => {
    for (let s = Math.max(1, i - MOST + 1); s <= i; s++) for (let m = i - s + 1; m <= from[s - 1]; m++) if (isRight(holds(o, p, l, Array.from({ length: m }, (_, j) => s + j)))) return true;
    return false;
  }));
  console.log(["CUTS", f.split("/").pop(), truth.letters.length - lost.length, truth.letters.length, p.list.length, runs, Math.round(ms), lost.map((l) => l.ch).join("")].join("\t"));
}
