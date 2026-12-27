// Generate the public sample illustrations and exercise each card in the six bundled handwriting fonts.
// Run from maker/ with node tools/card-examples.mjs. Sample pictures never populate a person's card.
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import sharp from "sharp";

const code = await build({
  stdin: { contents: 'export { renderCard } from "./lib/cards/render"; export { designs } from "./lib/cards/options"; export { HANDS } from "./lib/hands"; export { NAME } from "./lib/site";', resolveDir: process.cwd() },
  bundle: true, write: false, platform: "browser", format: "iife", globalName: "cards", define: { "process.env": "{}" },
});
const artwork = ["hills", "cat", "sunset", "cup", "dog", "car", "plant", "cake", "plate", "cat2"];
const pictures = artwork.map(name => readFileSync(`tools/card-example-art/${name}.svg`).toString("base64"));
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? "chrome" });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: code.outputFiles[0].text });
  const hands = await page.evaluate(() => cards.HANDS);
  const fonts = hands.map(id => readFileSync(`public/hands/${id}.woff2`).toString("base64"));
  const { examples, failures, total } = await page.evaluate(async ({ fonts, pictures }) => {
    const { renderCard, designs, NAME } = cards;
    const canvas = document.createElement("canvas"), examples = {}, failures = [];
    const samples = await Promise.all(pictures.map(async data => {
      const image = new Image();
      image.src = "data:image/svg+xml;base64," + data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1000; canvas.height = 1000;
      canvas.getContext("2d").drawImage(image, 0, 0, 1000, 1000);
      return { canvas, x: .5, y: .5 };
    }));
    const scenes = {
      photo: [0], portrait: [7], instant: [1], bloom: [6], stamp: [5], night: [2], keepsake: [4], sunbeam: [2],
      duo: [1, 9], booth: [1, 4, 9], grid: [3, 6, 8, 1], film: [0, 5, 2], album: [4, 1, 6, 3, 8], confetti: [7, 0, 3, 1, 4, 6],
    };
    let total = 0;
    for (const [index, data] of fonts.entries()) {
      const family = "Sample" + index;
      document.fonts.add(await new FontFace(family, `url(data:font/woff2;base64,${data})`).load());
      for (const [design, { example: message, photos: count = 0 }] of Object.entries(designs)) {
        const photos = (scenes[design] ?? []).slice(0, count).map(index => samples[index]);
        if (photos.length !== count) throw new Error(`Missing example images for ${design}`);
        for (const shape of ["post", "story"]) for (const credit of [undefined, "Made with " + NAME]) {
          total++;
          if (!renderCard(canvas, { design, shape, credit, message, family, photos })) failures.push({ design, shape, index, credit });
          else if (index === 0 && shape === "post" && !credit) examples[design] = canvas.toDataURL().split(",")[1];
        }
      }
    }
    return { examples, failures, total };
  }, { fonts, pictures });
  console.log(total, "cases checked.", failures);
  if (failures.length) process.exitCode = 1;
  mkdirSync("public/cards", { recursive: true });
  for (const [design, png] of Object.entries(examples))
    await sharp(Buffer.from(png, "base64")).resize(432, 540).webp({ quality: 90 }).toFile(`public/cards/${design}.webp`);
} finally { await browser.close(); }
