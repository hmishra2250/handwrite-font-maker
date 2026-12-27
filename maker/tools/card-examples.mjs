// Regenerate homepage examples and verify the handwritten layouts with all six bundled sample hands.
// Run from maker/ with node tools/card-examples.mjs
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const code = await build({
  stdin: { contents: 'export { renderCard } from "./lib/cards/render"; export { designs } from "./lib/cards/options"; export { HANDS } from "./lib/hands"; export { NAME } from "./lib/site";', resolveDir: process.cwd() },
  bundle: true, write: false, platform: "browser", format: "iife", globalName: "cards", define: { "process.env": "{}" },
});
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: code.outputFiles[0].text });
  const hands = await page.evaluate(() => cards.HANDS);
  const fonts = hands.map(id => readFileSync(`public/hands/${id}.woff2`).toString("base64"));
  const { examples, failures, total } = await page.evaluate(async fonts => {
    const { renderCard, designs, NAME } = cards;
    const canvas = document.createElement("canvas"), examples = {}, failures = [];
    let total = 0;
    for (const [index, data] of fonts.entries()) {
      const family = "Sample" + index;
      document.fonts.add(await new FontFace(family, `url(data:font/woff2;base64,${data})`).load());
      for (const [design, { example: message }] of Object.entries(designs)) {
        for (const shape of ["post", "story"]) for (const credit of [undefined, "Made with " + NAME]) {
          total++;
          if (!renderCard(canvas, { design, shape, credit, message, family })) failures.push({ design, shape, index, credit });
          else if (index === 0 && shape === "post" && !credit) examples[design] = canvas.toDataURL().split(",")[1];
        }
      }
    }
    return { examples, failures, total };
  }, fonts);
  console.log(total, "cases checked.", failures);
  if (failures.length) process.exitCode = 1;
  mkdirSync("public/cards", { recursive: true });
  for (const [design, png] of Object.entries(examples))
    await sharp(Buffer.from(png, "base64")).resize(432, 540).webp({ quality: 90 }).toFile(`public/cards/${design}.webp`);
} finally { await browser.close(); }
