// Makes the picture that shows up when somebody shares a link (public/share.png) and the icons of the site, in one of the example hands.
// node tools/share.mjs   (uses the Chromium of Playwright; run it again after changing public/hands/2.woff2)
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const face = (name, file) => `@font-face { font-family: "${name}"; src: url(data:font/woff2;base64,${readFileSync(path.join(root, "public", file)).toString("base64")}) }`;
const FONTS = face("Hand", "hands/2.woff2") + face("Text", "type/alegreya-sans-700-latin.woff2");
// The colours are those of app/globals.css.
const share = `<style>${FONTS}
  body { margin: 0; width: 1200px; height: 630px; position: relative; overflow: hidden; color: #40299f; background-color: #fcfcff;
    background-image: linear-gradient(#c2c0ec 1px, transparent 1px), linear-gradient(90deg, #c2c0ec 1px, transparent 1px), linear-gradient(#e4e3f7 1px, transparent 1px);
    background-size: 48px 48px, 48px 48px, 48px 12px; background-position: 0 6px }
  i { position: absolute; inset: 0 auto 0 143px; width: 2px; background: #f29db1 }
  h1 { position: absolute; margin: 0; left: 180px; top: 45px; font: 400 150px/144px Hand }
  p { position: absolute; margin: 0; left: 168px; bottom: 47px; padding: 0 12px; font: 38px/48px Text; color: #2a2547; background: #fcfcff }
</style><i></i><h1>Turn your<br>handwriting<br>into a font</h1><p>Six lines, one photo. Free, and nothing is uploaded.</p>`;
const icon = (size, round) => `<style>${FONTS}
  body { margin: 0 } div { width: ${size}px; height: ${size}px; border-radius: ${round * size}px; background: #40299f; color: #fff; overflow: hidden; text-align: center; font: ${size * 1.12}px/${size * 0.88}px Hand; -webkit-text-stroke: ${size * 0.035}px #fff }
</style><div>a</div>`;

const browser = await chromium.launch(), page = await browser.newPage();
for (const [file, html, width, height] of [["public/share.png", share, 1200, 630], ["app/icon.png", icon(96, 0.2), 96, 96], ["app/apple-icon.png", icon(180, 0), 180, 180]]) {
  await page.setViewportSize({ width, height });
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(root, file), omitBackground: true });
}
await browser.close();
