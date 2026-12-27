// Writes font files for a test person: node tools/run.mjs tools/font/build.ts <fixture.json> <output folder> [formats, default ttf,otf] [plain | real]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compileFont } from "@/lib/font";
import { buildSpec } from "@/lib/glyphs";
import type { FontFormat, Project } from "@/lib/types";
import { plainFont } from "./plain";

const [file, out, formats = "ttf,otf", design = "plain"] = process.argv.slice(2);
const project: Project = JSON.parse(readFileSync(file, "utf8")), spec = design === "real" ? buildSpec(project) : plainFont(project).spec;
mkdirSync(out, { recursive: true });
for (const format of formats.split(",") as FontFormat[]) {
  const before = process.cpuUsage(), font = await compileFont(spec, format), used = process.cpuUsage(before);
  const to = path.join(out, `${path.basename(file, ".json")}-${design}.${format}`);
  writeFileSync(to, font);
  console.log(`${to}  ${spec.glyphs.length} glyphs, ${(font.length / 1024).toFixed(1)} KB, ${((used.user + used.system) / 1000).toFixed(0)} ms of processor time`);
}
