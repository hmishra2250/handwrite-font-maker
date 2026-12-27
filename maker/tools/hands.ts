// Makes the example fonts of the website from writers of the open UJI collection (lib/hands.ts), the way the app would
// make them from a photo of the six lines: with the characters of the lines, and everything else built or made up.
// node tools/run.mjs tools/hands.ts FIXTURES_DIR   (what tools/fixtures.ts writes)
import { readFileSync, writeFileSync } from "node:fs";
import { compileFont } from "@/lib/font";
import { buildSpec } from "@/lib/glyphs";
import { HANDS, NEAT, ONE_LINE } from "@/lib/hands";
import { COPY_LINES } from "@/lib/lines";
import { BASIC } from "@/lib/studio/chars";
import { loadStyles, suggestLetters } from "@/lib/suggest";
import { DEFAULTS, type Project } from "@/lib/types";

const dir = process.argv[2], styles = loadStyles(new Uint8Array(readFileSync("public/styles.bin")).buffer);
async function make(name: string, who: number, { lines = COPY_LINES, neat = DEFAULTS.neat, text }: { lines?: readonly string[]; neat?: number; text?: string } = {}) {
  const person = JSON.parse(readFileSync(`${dir}/trn-W${String(who).padStart(2, "0")}.json`, "utf8")) as Project, left = [...lines.join("")];
  // Every letter as often as it is in the lines, but nobody in the collection wrote one more than twice.
  const own = person.letters.filter((l) => { const i = left.indexOf(l.ch); return i >= 0 && left.splice(i, 1); }), has = new Set(own.map((l) => l.ch));
  const letters = [...own, ...suggestLetters(own, [...BASIC].filter((c) => !has.has(c)), styles)];
  const spec = buildSpec({ ...person, name: `Hand ${name}`, letters, settings: { ...DEFAULTS, neat } }, "Regular", text), file = await compileFont(spec, "woff2");
  writeFileSync(`public/hands/${name}.woff2`, file);
  console.log(name, own.length, "written", letters.length - own.length, "made up", spec.glyphs.length, "glyphs", Math.round(file.length / 1024), "KB");
}
for (const who of HANDS) await make(String(who), who);
await make("as-written", NEAT.hand, { neat: 0, text: NEAT.text });
await make("very-neat", NEAT.hand, { neat: 1, text: NEAT.text });
await make("one-line", ONE_LINE.hand, { lines: COPY_LINES.slice(0, 1), text: ONE_LINE.text });
