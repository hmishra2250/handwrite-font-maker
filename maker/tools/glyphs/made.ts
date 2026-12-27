// Everything a font holds that the person did not write, as a contact sheet: node tools/run.mjs tools/glyphs/made.ts <out.png> <project.json> [characters to hide]
// ONLY=ßæ CELL=200 STYLE=Bold shows just those, larger, in bold.
import { readFileSync } from "node:fs";
import { buildSpec } from "@/lib/glyphs";
import type { FontSpec, Project } from "@/lib/types";
import { contactSheet, outlinePath } from "../picture";

const [out, file, hide = ""] = process.argv.slice(2), project: Project = JSON.parse(readFileSync(file, "utf8")), hidden = new Set(hide === "accents" ? "áéíóúüñÁÉÍÓÚÜÑ¿¡€ºª" : hide);
project.letters = project.letters.filter((l) => !hidden.has(l.ch));
const spec = buildSpec(project, (process.env.STYLE ?? "Regular") as FontSpec["style"]), wrote = new Set(project.letters.map((l) => l.ch.codePointAt(0)!));
const only = process.env.ONLY && new Set(process.env.ONLY), cell = Number(process.env.CELL ?? 92);
const made = spec.glyphs.filter((g) => g.codes.length && g.outline.length && (only ? only.has(String.fromCodePoint(g.codes[0])) : !wrote.has(g.codes[0])));
await contactSheet(out, made.map((g) => ({ label: String.fromCodePoint(g.codes[0]), path: outlinePath(g.outline), advance: g.advance })), Math.floor(1840 / cell), cell);
console.log(spec.glyphs.length, "glyphs,", made.length, "made");
