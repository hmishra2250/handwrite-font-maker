// Draws every letter of some fixtures as fitted curves, to look at: node tools/run.mjs tools/font/outlines.ts <out.png> <fixture.json> [characters]
import { readFileSync } from "node:fs";
import { inkToOutline, outlineToSvg } from "@/lib/font/outline";
import type { Project } from "@/lib/types";
import { contactSheet } from "../picture";

const [out, file, chars] = process.argv.slice(2);
const project: Project = JSON.parse(readFileSync(file, "utf8"));
const letters = project.letters.filter((l) => !chars || chars.includes(l.ch));
const start = performance.now(), outlines = letters.map((l) => inkToOutline(l.ink)), ms = performance.now() - start;
console.log(`${letters.length} letters, ${(ms / letters.length).toFixed(2)} ms each, ${(outlines.flat(2).length / letters.length).toFixed(1)} curves each`);
await contactSheet(out, letters.map((l, i) => ({ label: l.ch, path: outlineToSvg(outlines[i]) })));
