// How well does the first look guess how high the writing is? Writes the pieces of writing it keeps for each photo, with the true height of a small x where it is known.
// node tools/run.mjs tools/photo/size.ts OUT.jsonl [--part 1/3] DIR [DIR ...]
import { appendFileSync, existsSync, readdirSync, writeFileSync } from "node:fs";
import { firstLook, usualHeight } from "@/lib/photo/frame";
import { loadPhoto, loadTruth } from "./load";

const args = process.argv.slice(2), at = args.indexOf("--part"), [a, b] = at < 0 ? [1, 1] : args.splice(at, 2)[1].split("/").map(Number), [out, ...dirs] = args;
writeFileSync(out, "");
for (const f of dirs.flatMap((d) => readdirSync(d).filter((x) => /\.jpe?g$/i.test(x)).sort().map((x) => `${d}/${x}`)).filter((_, i) => i % b === a - 1)) {
  const { data, w, h } = await loadPhoto(f), { rough, k, first } = firstLook(data, w, h), truth = existsSync(f.replace(/\.jpg$/, ".json")) ? loadTruth(f) : null;
  const heights = rough?.list.map((q) => q.y1 - q.y0 + 1) ?? [];
  appendFileSync(out, JSON.stringify({ file: f.split("/").slice(-2).join("/"), k, xh: truth && truth.xhPixels / k, paper: truth?.paper, pen: truth?.pen, noise: first.noise, nib: rough?.pen, usual: usualHeight(heights), pieces: rough?.list.map((q) => [q.x0, q.y0, q.x1, q.y1, q.size]) ?? [] }) + "\n");
}
