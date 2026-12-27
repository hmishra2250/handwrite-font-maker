// Tries the sheet in real browsers: labels drawn with the browser's fonts, the page as SVG, the PDF in Firefox's reader,
// and reading a photo in a worker. node tools/run.mjs tools/sheet/browsers.ts OUT_FOLDER [PHOTO...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename, join } from "node:path";
import { build } from "esbuild";
import { chromium, firefox, webkit } from "playwright";

const [out, ...photos] = process.argv.slice(2), OWN = "aé₹őжअ漢♥☺\u{1F600}\u{10FFFE}";
mkdirSync(out, { recursive: true });
const code = `import * as sheet from "@/lib/sheet";
self.sheet = sheet;
self.onmessage = async ({ data }) => {
  const shot = await createImageBitmap(await (await fetch(data)).blob()), c = new OffscreenCanvas(shot.width, shot.height), pen = c.getContext("2d");
  pen.drawImage(shot, 0, 0);
  const { data: d, width, height } = pen.getImageData(0, 0, c.width, c.height), t0 = performance.now(), looks = sheet.looksLikeSheet(d, width, height), t1 = performance.now(), read = sheet.readSheet(d, width, height), t2 = performance.now();
  self.postMessage({ looks, look: t1 - t0, read: t2 - t1, ok: read.ok, letters: read.ok ? read.letters.map((l) => l.ch).join("") : read.why });
};`;
const { outputFiles } = await build({ stdin: { contents: code, resolveDir: process.cwd(), loader: "ts" }, bundle: true, write: false, format: "iife", target: "es2022", alias: { "@": process.cwd() }, minify: true }), script = outputFiles[0].text;
console.log(`all of lib/sheet: ${(script.length / 1024).toFixed(0)} KB of script`);
let pdf = Buffer.alloc(0);
const server = createServer((req, res) => {
  const name = decodeURIComponent(req.url!.slice(1)), photo = photos.find((p) => basename(p) === name);
  const [type, body] = name === "sheet.js" ? ["text/javascript", script] : name === "sheet.pdf" ? ["application/pdf", pdf] : photo ? ["image/jpeg", readFileSync(photo)] : ["text/html", '<!doctype html><meta charset="utf-8"><script src="/sheet.js"></script><body style="margin:0">'];
  res.writeHead(200, { "content-type": type }).end(body);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const home = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
type Sheet = typeof import("@/lib/sheet");
for (const [name, kind] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await kind.launch().catch(() => console.log(name, "is not installed"));
  if (!browser) continue;
  const page = await browser.newPage({ viewport: { width: 1050, height: 1485 } });
  page.on("pageerror", (e) => console.log(name, "ERROR", e.message));
  await page.goto(home);
  const made = await page.evaluate((own) => {
    const { layoutSheet, sheetPdf, sheetSvg, drawLabel } = (self as unknown as { sheet: Sheet }).sheet, pages = layoutSheet("custom", own);
    document.body.innerHTML = sheetSvg(pages[0], "a4", drawLabel);
    (document.body.firstElementChild as SVGElement).setAttribute("style", "width:1050px;height:1485px;display:block");
    return { drawn: [...own].map((c) => `${c}:${drawLabel(c)?.length ?? "none"}`).join(" "), pdf: Array.from(sheetPdf(pages, "a4", drawLabel)) };
  }, OWN);
  await page.screenshot({ path: join(out, `${name}-svg.png`) });
  console.log(name, "rings per label:", made.drawn);
  for (const photo of photos) console.log(name, basename(photo), await page.evaluate((file) => new Promise((done, fail) => {
    const w = new Worker("/sheet.js");
    w.onmessage = (e) => done(JSON.stringify(e.data));
    w.onerror = (e) => fail(new Error(e.message));
    w.postMessage(file);
  }), `/${basename(photo)}`));
  if (name === "firefox") {
    pdf = Buffer.from(made.pdf);
    writeFileSync(join(out, "own.pdf"), pdf);
    await page.goto(`${home}sheet.pdf`).catch(() => {});
    await page.waitForTimeout(4000);
    await page.screenshot({ path: join(out, "firefox-pdf.png") });
  }
  await browser.close();
}
server.close();
