// The same paragraph with one setting at several values: node tools/run.mjs tools/glyphs/slide.ts <out.png> <setting> <value,value,...> <project.json>...
// The setting is any of `Settings`, or "style" with Light, Regular and Bold. TEXT, SIZE and WIDTH change what is set and how large.
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildSpec } from "@/lib/glyphs";
import type { FontSpec, Project } from "@/lib/types";
import { picture, setText } from "./set";

const { TEXT = "Dear Tom, thank you for the 24 postcards! \"Are you ready?\" asked Eva. Très café, señor Müller & Łódź, if fjord ½ €", SIZE = "34", WIDTH = "470" } = process.env;
const [out, name, list, ...files] = process.argv.slice(2), values = list.split(","), width = Number(WIDTH);
await picture(out, files.flatMap((file) => {
  const p: Project = JSON.parse(readFileSync(file, "utf8"));
  return values.map((v) => {
    const spec = name === "style" ? buildSpec(p, v as FontSpec["style"], TEXT) : buildSpec({ ...p, settings: { ...p.settings, [name]: JSON.parse(v) } }, "Regular", TEXT);
    return { caption: `${path.basename(file)} ${name} ${v}`, ...setText(spec, TEXT, Number(SIZE), width) };
  });
}), width, values.length);
