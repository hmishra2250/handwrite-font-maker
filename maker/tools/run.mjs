// Runs a TypeScript tool with the same imports the app uses: node tools/run.mjs tools/some-tool.ts [arguments]
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [file, ...rest] = process.argv.slice(2);
const dir = mkdtempSync(path.join(root, "node_modules/.run-"));
const outfile = path.join(dir, "tool.mjs");
try {
  await build({ entryPoints: [path.resolve(file)], outfile, bundle: true, platform: "node", format: "esm", target: "node22", packages: "external", alias: { "@": root }, sourcemap: "inline", logLevel: "warning" });
  process.argv = [process.argv[0], file, ...rest];
  await import(pathToFileURL(outfile).href);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
