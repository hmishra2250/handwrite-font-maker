// The same paragraph in plain fixed side bearings (left) and as this app spaces it (right): node tools/run.mjs tools/glyphs/compare.ts <out.png> <project.json>...
// How to judge it: half close your eyes. A word should be one even grey band without dark clumps or holes, above all at To, Yo, rk, ly, "A and y."; words
// should stand clearly apart, yet lines should not look like rows of single words; no letter should jump off the line or stick out by its size.
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildSpec } from "@/lib/glyphs";
import type { FontSpec, Project } from "@/lib/types";
import { picture, setText } from "./set";

const TEXT = process.env.TEXT ?? "Dear Tom, thank you for the lovely postcards! We will visit Yorkshire on 24 May; I hope that suits you. \"Are you ready?\" asked Eva. Very often, the first letter of a word is just fine.";
const [out, ...files] = process.argv.slice(2), size = Number(process.env.SIZE ?? 34), width = Number(process.env.WIDTH ?? 640);

/** What most free tools do: the same white on both sides of every letter's box, and no kerning. */
function plain(spec: FontSpec): FontSpec {
  const side = 45;
  return { ...spec, kerning: [], glyphs: spec.glyphs.map((g) => {
    if (!g.outline.length) return g;
    const xs = g.outline.flat(2).map((p) => p[0]), lo = Math.min(...xs), hi = Math.max(...xs);
    return { ...g, outline: g.outline.map((c) => c.map((q) => q.map(([x, y]) => [x - lo + side, y])) as typeof c), advance: hi - lo + 2 * side };
  }) };
}
const blocks = files.flatMap((file) => {
  const project: Project = JSON.parse(readFileSync(file, "utf8")), as = (neat: number) => buildSpec({ ...project, settings: { ...project.settings, neat } });
  const mine = as(0.5), theirs = plain(as(0));
  return [{ caption: `${path.basename(file)} plain`, ...setText(theirs, TEXT, size, width) }, { caption: `${path.basename(file)} ours, ${mine.kerning.length} pairs`, ...setText(mine, TEXT, size, width) }];
});
await picture(out, blocks, width, 2);
