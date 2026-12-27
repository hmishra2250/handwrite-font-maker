// Packs a TypeScript tool into one file that runs anywhere with Node: node tools/pack.mjs tools/some-tool.ts OUT.mjs
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await build({ entryPoints: [path.resolve(process.argv[2])], outfile: process.argv[3], bundle: true, platform: "node", format: "esm", target: "node22", external: ["sharp"], alias: { "@": root }, logLevel: "warning" });
