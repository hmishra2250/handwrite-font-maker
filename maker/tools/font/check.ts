// Tries fonts in programs that others wrote: node tools/run.mjs tools/font/check.ts <output folder> <what> ... [--only=python,fontforge,mac,browsers]
// <what> is a fixture.json for a plain font of that person, real:<fixture.json> for the one a visitor gets, or "hard" for the hard cases.
// PYTHON names a Python that has the libraries listed in check.py.
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { compileFont } from "@/lib/font";
import { buildSpec } from "@/lib/glyphs";
import type { FontFormat, FontSpec, Ink, Project } from "@/lib/types";
import { hardCases, plainFont } from "./plain";

const [out, ...rest] = process.argv.slice(2), only = rest.find((a) => a.startsWith("--only="))?.slice(7).split(","), here = path.resolve("tools/font");
const fonts: { name: string; spec: FontSpec; inks: Record<string, Ink> }[] = rest.filter((a) => !a.startsWith("--")).flatMap((what) => {
  if (what === "hard") return Object.entries(hardCases()).map(([name, spec]) => ({ name: name.replaceAll(" ", "-"), spec, inks: {} }));
  const real = what.startsWith("real:"), file = what.replace("real:", ""), project: Project = JSON.parse(readFileSync(file, "utf8")), name = path.basename(file, ".json");
  return [real ? { name: `${name}-real`, spec: buildSpec(project), inks: {} } : { name, ...plainFont(project) }];
});
mkdirSync(out, { recursive: true });
/** How wide text should be when its letters take turns and its pairs kern. */
function width(spec: FontSpec, text: string): number {
  const used = new Map<string, number>(), names = [...text].map((ch) => {
    const first = spec.glyphs.find((g) => g.codes.includes(ch.codePointAt(0)!))!.name, all = [first, ...(spec.alternates[first] ?? [])], n = used.get(ch) ?? 0;
    used.set(ch, n + 1);
    return all[n % all.length];
  });
  const kern = names.slice(1).map((right, i) => spec.kerning.find((k) => k.left === names[i] && k.right === right)?.by ?? 0);
  return [...names.map((n) => spec.glyphs.find((g) => g.name === n)!.advance), ...kern].reduce((sum, v) => sum + v, 0);
}
type Entry = { file: string; shapes: boolean; inks: [name: string, glyph: number, ink: Ink][]; turning: string[]; kerning: [string, string, number][]; widths: [string, number][] };
const list: Entry[] = [];
for (const { name, spec, inks } of fonts) for (const format of ["ttf", "otf", "woff", "woff2"] as FontFormat[]) {
  const file = `${name}.${format}`, byName = new Map(spec.glyphs.map((g) => [g.name, g])), typed = (n: string) => String.fromCodePoint(...(byName.get(n)?.codes.slice(0, 1) ?? []));
  writeFileSync(path.join(out, file), await compileFont(spec, format));
  const kerning = spec.kerning.filter((k) => typed(k.left) && typed(k.right) && Math.abs(k.by) < 30000).slice(0, 300).map((k): [string, string, number] => [typed(k.left), typed(k.right), Math.round(k.by)]);
  const turning = Object.keys(spec.alternates).map(typed).filter((c) => /\p{L}/u.test(c)).slice(0, 80);
  const widths = (turning.includes("e") ? ["ee", "eeee", "e e e", "e, e; e e"] : []).map((t): [string, number] => [t, width(spec, t)]);
  const places = Object.entries(inks).map(([n, ink]): Entry["inks"][number] => [n, spec.glyphs.findIndex((g) => g.name === n), ink]);
  const entry: Entry = { file, shapes: !format.startsWith("woff"), inks: places, turning, kerning, widths };
  list.push(entry);
  if (format !== "woff2") continue;
  // Google's own tool turns the packed font back into a plain one, which must then pass as well. A few of its glyphs will do.
  const copy = path.join(out, `${name}-unpacked.woff2`);
  copyFileSync(path.join(out, file), copy);
  if (spawnSync("woff2_decompress", [copy]).status === 0) list.push({ ...entry, file: `${name}-unpacked.ttf`, shapes: true, inks: places.filter((_, i) => i % 10 === 0) });
  else console.log(`BAD  ${file} - woff2_decompress refuses it, or is not installed`);
}
writeFileSync(path.join(out, "fonts.json"), JSON.stringify(list));

const steps: Record<string, [string, string[]]> = {
  python: [process.env.PYTHON ?? "python3", ["-I", "-u", path.join(here, "check.py"), out]],
  fontforge: ["fontforge", ["-quiet", "-script", path.join(here, "forge.py"), out]],
  mac: ["swift", [path.join(here, "mac.swift"), path.join(out, "mac.png"), ...list.filter((f) => f.shapes).map((f) => path.join(out, f.file))]],
};
let failed = false;
for (const [step, [command, args]] of Object.entries(steps)) {
  if (only && !only.includes(step)) continue;
  console.log(`\n== ${step}`);
  failed = spawnSync(command, args, { stdio: "inherit" }).status !== 0 || failed;
}
if (!only || only.includes("browsers")) {
  console.log("\n== browsers");
  failed = !(await (await import("./browsers")).browsers(out, list)) || failed;
}
process.exitCode = failed ? 1 : 0;
