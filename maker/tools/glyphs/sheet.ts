// Draws every letter of some projects as contact sheets: node tools/run.mjs tools/glyphs/sheet.ts <output folder> <project.json>...
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Project } from "@/lib/types";
import { contactSheet, inkPath } from "../picture";

const [out, ...files] = process.argv.slice(2);
for (const file of files) {
  const project: Project = JSON.parse(readFileSync(file, "utf8"));
  await contactSheet(path.join(out, `sheet-${path.basename(file, ".json")}.png`), project.letters.map((l) => ({ label: l.ch, path: inkPath(l.ink) })), 20, 90);
}
