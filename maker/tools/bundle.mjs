// Makes one file out of a tool, to run on another machine that only has node: node tools/bundle.mjs tools/photo/label.ts OUT.mjs
import { build } from "esbuild";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), [file, outfile] = process.argv.slice(2);
await build({ entryPoints: [path.resolve(file)], outfile, bundle: true, platform: "node", format: "esm", target: "node22", external: ["sharp", "esbuild"], alias: { "@": root }, logLevel: "warning", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
