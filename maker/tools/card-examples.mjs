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

    // Only the example postcard has a landscape. The editor starts with an empty photo slot.
    const landscape = document.createElement("canvas");
    landscape.width = 976;
    landscape.height = 820;
    const g = landscape.getContext("2d");
    function rect(x,y,w,h,f){g.fillStyle=f;g.fillRect(x,y,w,h)}
    function oval(x,y,a,b,f){g.beginPath();g.ellipse(x,y,a,b,0,0,Math.PI*2);g.fillStyle=f;g.fill()}
    function path(d,f){g.fillStyle=f;g.fill(new Path2D(d))}
    rect(0,0,976,820,'#a4d4dd');oval(688,175,99,99,'#fff1be');
    path('M0 425 L0 279 L123 171 L194 214 L262 165 L435 340 L535 277 L589 307 L807 220 L976 350 L976 489 Z','#618c99');
    path('M0 400 L0 348 Q169 258 410 390 Q811 212 976 254 L976 478 Z','#335462');
    rect(0,420,976,400,'#66acac');
    for(let j=0;j<60;j++)rect((j*241)%976,420+(j*109)%400,30+j%7*20,3,j%3?'#89c8bf':'#458f99');
    path('M0 228 L81 282 L133 280 L193 355 L268 370 L351 424 L95 501 L0 512Z','#17443b');
    path('M976 262 L864 355 L765 375 L676 449 L976 550Z','#1b5149');
    path('M0 747 Q158 650 438 733 T976 673 L976 820 L0 820 Z','#144239');
    for(const [x,y,k] of [[18,724,1.4],[100,716,.94],[150,726,.63],[930,737,1.38],[835,770,.8],[787,770,.51]]){
    g.save();g.translate(x,y);g.scale(k,k);path('M-12 14 L-8 -72 L-105 -50 L-51 -135 L-81 -121 L-34 -224 L-55 -207 L0 -374 L62 -201 L35 -221 L87 -117 L54 -134 L101 -53 L10 -75 L12 12Z','#144239');g.restore()}
    path('M360 592 L615 592 L570 628 L418 624Z','#ba402b');path('M383 577 L498 428 L498 577Z','#fff7da');path('M511 461 L580 577 L511 577Z','#f7bc51');
    let total = 0;
    for (const [index, data] of fonts.entries()) {
      const family = "Sample" + index;
      document.fonts.add(await new FontFace(family, `url(data:font/woff2;base64,${data})`).load());
      for (const [design, { example: message }] of Object.entries(designs)) {
        for (const shape of ["post", "story"]) for (const credit of [undefined, "Made with " + NAME]) {
          total++;
          if (!renderCard(canvas, { design, shape, credit, message, family, photo: design === "photo" ? landscape : undefined })) failures.push({ design, shape, index, credit });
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
