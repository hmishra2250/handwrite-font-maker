import { chromium, firefox, webkit } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

export type Shown = { file: string; widths: [text: string, units: number][] };

/** Loads fonts in three browsers, takes a picture, and measures text: its width tells which writings were shown. */
export async function browsers(folder: string, fonts: Shown[]): Promise<boolean> {
  let bad = 0;
  const wrong = (what: string) => {
    bad++;
    console.log("BAD ", what);
  };
  for (const kind of [chromium, firefox, webkit]) {
    const browser = await kind.launch().catch((e: Error) => wrong(`${kind.name()} did not start, so nothing was tried in it: ${e.message.split("\n")[0]}`));
    if (!browser) continue;
    const page = await browser.newPage({ viewport: { width: 1100, height: 74 * fonts.length + 20 }, deviceScaleFactor: 2 }), complaints: string[] = [];
    page.on("console", (m) => /font|OTS|sanitiz/i.test(m.text()) && complaints.push(m.text()));
    await page.setContent("<body style='margin:10px;background:#fff'></body>");
    for (const { file, widths } of fonts) {
      const result = await page.evaluate(async ({ data, id, widths, byWord }) => {
        try {
          const face = await new FontFace(id, Uint8Array.from(atob(data), (c) => c.charCodeAt(0))).load();
          document.fonts.add(face);
        } catch (e) {
          return { problem: String(e), wrong: [] };
        }
        document.body.insertAdjacentHTML("beforeend", `<p style="font:40px '${id}';margin:0;height:50px;white-space:nowrap">Hello, little letters: see the ee, ll and that fi. To Va</p><p style="font:17px '${id}';margin:0;height:24px;white-space:nowrap">Hello, little letters: see the ee, ll and that fi. To Va &nbsp; <span style="font:11px monospace">${id}</span></p>`);
        // Text on a canvas and text in the page take different ways through a browser. Chrome's canvas lays out word by
        // word, and letters take turns only within words, unless it is asked for legible text.
        const canvas = document.createElement("canvas").getContext("2d")!, span = document.body.appendChild(document.createElement("span")), wrong: string[] = [];
        canvas.font = span.style.font = `1000px "${id}"`;
        canvas.textRendering = "optimizeLegibility";
        span.style.cssText += ";position:absolute;white-space:pre;visibility:hidden";
        for (const [text, units] of widths) {
          span.textContent = text;
          const drawn = canvas.measureText(text).width, laid = span.getBoundingClientRect().width;
          if (Math.abs(drawn - units) > 1.5) wrong.push(`"${text}" on a canvas is ${drawn.toFixed(0)}, not ${units}`);
          if (Math.abs(laid - units) > 1.5 && !(byWord && text.includes(" "))) wrong.push(`"${text}" in the page is ${laid.toFixed(0)}, not ${units}`);
        }
        span.remove();
        return { problem: "", wrong };
        // Safari paints a line as one, but measures it word by word. So its box can be a little narrower than the text.
      }, { data: readFileSync(path.join(folder, file)).toString("base64"), id: file, widths, byWord: kind === webkit });
      if (result.problem || result.wrong.length) wrong(`${file} - ${kind.name()}: ${[result.problem, ...result.wrong].filter(Boolean).join("; ")}`);
    }
    if (complaints.length) wrong(`${kind.name()} complains: ${[...new Set(complaints)].slice(0, 5).join(" / ")}`);
    console.log(`${kind.name()} ${browser.version()} has tried ${fonts.length} fonts and measured ${fonts.reduce((n, f) => n + f.widths.length, 0)} texts, ${bad ? `with ${bad} problems so far` : "all fine"}`);
    await page.screenshot({ path: path.join(folder, `${kind.name()}.png`) });
    await browser.close();
  }
  return !bad;
}
