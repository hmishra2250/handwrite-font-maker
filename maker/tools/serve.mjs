// Serves the finished website from a folder, as strictly as a real host: node tools/serve.mjs [FOLDER] [PORT]
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const [dir = "out", port = "3160"] = process.argv.slice(2);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".xml": "application/xml" };
if (!existsSync(path.join(dir, "index.html"))) throw new Error(`There is no website in ${path.resolve(dir)}. Run npm run build first.`);

createServer((q, r) => {
  let url;
  try { url = decodeURIComponent(new URL(q.url, "http://localhost").pathname); } catch { return r.writeHead(400).end(); }
  const at = path.join(dir, path.normalize(url)), folder = existsSync(at) && statSync(at).isDirectory();
  if (folder && !url.endsWith("/")) return r.writeHead(308, { location: `${url}/` }).end();
  const file = folder ? path.join(at, "index.html") : at, found = existsSync(file), send = found ? file : path.join(dir, "404.html");
  r.writeHead(found ? 200 : 404, { "content-type": TYPES[path.extname(send)] ?? "application/octet-stream" }).end(readFileSync(send));
}).listen(Number(port), "localhost", () => console.log(`http://localhost:${port}`));
