// Writes the licences of all code that the website sends to a browser into one file: node tools/licences.mjs
// Run it after a change of dependencies. tests/licences.test.ts says when that was forgotten.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

/** The packages that end up in the finished site, with what they bring along themselves. */
export const SHIPPED = ["next", "react", "react-dom", "scheduler", "@swc/helpers", "perfect-freehand", "clipper2-ts", "pdf-lib", "@pdf-lib/standard-fonts", "@pdf-lib/upng", "pako", "tslib"];
// Where npm has put two versions of a package, pdf-lib uses the one in its own folder.
const folder = (name) => [`node_modules/pdf-lib/node_modules/${name}`, `node_modules/${name}`].find(existsSync);

export function licences() {
  return ["The code below is part of this website. Each part keeps its own licence.\nThe website's own code is at https://github.com/hmishra2250/handwrite-font-maker, under the MIT licence.\n", ...SHIPPED.map((name) => {
    const at = folder(name), { version, license, homepage } = JSON.parse(readFileSync(`${at}/package.json`, "utf8"));
    const file = readdirSync(at).find((f) => /^(licen[cs]e|copying)/i.test(f));
    if (!file) throw new Error(`No licence in ${at}`);
    return `${"=".repeat(72)}\n${name} ${version} (${license})${homepage ? `\n${homepage}` : ""}\n\n${readFileSync(`${at}/${file}`, "utf8").replace(/\r\n/g, "\n").trim()}\n`;
  })].join("\n");
}
if (process.argv[1]?.endsWith("licences.mjs")) writeFileSync("public/third-party-licences.txt", licences());
