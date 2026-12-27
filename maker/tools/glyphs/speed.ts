// The work of a rebuild after each slider: node tools/run.mjs tools/glyphs/speed.ts <project.json> [moves]
// Time says little on a busy machine, so this counts processor instructions with /usr/bin/time (macOS). A fast core does about 15 million in a millisecond.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSpec } from "@/lib/glyphs";
import type { Project, Settings } from "@/lib/types";

const moves: Record<string, (i: number) => Partial<Settings>> = {
  first: () => ({}), spacing: (i) => ({ spacing: i }), slant: (i) => ({ slant: 1 + i * 0.3 }), neat: (i) => ({ neat: 0.52 + i * 0.01 }), weight: (i) => ({ weight: 0.05 + i * 0.03 }), vary: (i) => ({ vary: i % 2 > 0 }),
};
// TEXT="Some words" makes only the characters in it, as the page does while a slider moves.
const [file, count = "12", move] = process.argv.slice(2), n = Number(count), { TEXT } = process.env;
if (move) {
  const project: Project = JSON.parse(readFileSync(file, "utf8")), build = (s: Partial<Settings>) => buildSpec({ ...project, settings: { ...project.settings, ...s } }, "Regular", TEXT);
  build({});
  if (move !== "first") for (let i = 0; i < n; i++) build(moves[move](i));
} else {
  const cost = (move: string) => {
    const { stderr } = spawnSync("/usr/bin/time", ["-l", process.execPath, fileURLToPath(import.meta.url), file, count, move], { encoding: "utf8" });
    return Number(/(\d+)\s+instructions retired/.exec(stderr)?.[1]) / 1e6;
  };
  const first = cost("first");
  console.log(`starting and building once ${first.toFixed(0)} million instructions`);
  for (const move of Object.keys(moves).slice(1)) { const each = (cost(move) - first) / n; console.log(`${move.padEnd(8)} ${each.toFixed(0).padStart(6)} million each, about ${(each / 15).toFixed(0)} ms`); }
}
