import { expect, test } from "@playwright/test";
import { build } from "esbuild";
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";

type API = typeof import("../../lib/cards/render") & typeof import("../../lib/cards/exports");

test("card layers contain only visible photo pixels and transparent handwriting", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Bitmap export is independent of viewport");
  const bundle = await build({
    stdin: { contents: 'export {renderCard,renderCardLayer} from "./lib/cards/render"; export {exportCardLayers} from "./lib/cards/exports";', resolveDir: process.cwd() },
    bundle: true, write: false, platform: "browser", format: "iife", globalName: "cardFiles", define: { "process.env": "{}" },
  });
  await page.goto("/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const api = (window as unknown as { cardFiles: API }).cardFiles;
    const source = document.createElement("canvas");
    source.width = 1440; source.height = 100;
    const g = source.getContext("2d")!;
    for (const [index, color] of ["#ff0000", "#00ff00", "#0000ff"].entries()) {
      g.fillStyle = color; g.fillRect(index * 480, 0, 480, 100);
    }
    const hidden = document.createElement("canvas");
    hidden.width = hidden.height = 100;
    hidden.getContext("2d")!.fillStyle = "#ff00ff";
    hidden.getContext("2d")!.fillRect(0, 0, 100, 100);
    const settings = { design: "photo" as const, shape: "post" as const, family: "Arial", message: "Hi", photos: [{ canvas: source, x: .5, y: .5 }, { canvas: hidden, x: .5, y: .5 }] };
    const full = document.createElement("canvas"), composed = document.createElement("canvas"), layer = document.createElement("canvas");
    if (!api.renderCard(full, settings)) throw new Error("The card did not fit");
    composed.width = full.width; composed.height = full.height;
    const combined = composed.getContext("2d")!;
    for (const kind of ["art", 0, "ink"] as const) {
      if (!api.renderCardLayer(layer, settings, kind)) throw new Error("The layer did not fit");
      combined.drawImage(layer, 0, 0);
    }
    const a = full.getContext("2d")!.getImageData(0, 0, full.width, full.height).data;
    const b = combined.getImageData(0, 0, full.width, full.height).data;
    let maxDelta = 0;
    for (let i = 0; i < a.length; i++) maxDelta = Math.max(maxDelta, Math.abs(a[i] - b[i]));
    const alpha = layer.getContext("2d")!.getImageData(0, 0, layer.width, layer.height).data;
    let hasInk = false;
    for (let i = 3; i < alpha.length; i += 4) if (alpha[i]) { hasInk = true; break; }
    const pdf = await api.exportCardLayers(settings, "pdf");
    const ink = await api.exportCardLayers(settings, "ink");
    return { maxDelta, hasInk, cornerAlpha: alpha[3], pdf: [...new Uint8Array(await pdf.arrayBuffer())], inkType: ink.type, sourceWidth: source.width, hiddenWidth: hidden.width };
  });
  expect(result.maxDelta).toBeLessThanOrEqual(2);
  expect(result.hasInk).toBe(true);
  expect(result.cornerAlpha).toBe(0);
  expect(result.inkType).toBe("image/png");
  expect(result.sourceWidth).toBe(1440);
  expect(result.hiddenWidth).toBe(100);
  const pdf = await PDFDocument.load(Uint8Array.from(result.pdf));
  expect(pdf.getPageCount()).toBe(1);
  const objects = pdf.getPages()[0].node.Resources()!.lookup(PDFName.of("XObject"), PDFDict);
  expect(objects.keys()).toHaveLength(3);
  const image = pdf.context.lookup(objects.values()[1]);
  if (!(image instanceof PDFRawStream)) throw new Error("Missing PDF photo");
  const pixels = decodePDFRawStream(image).decode();
  let visibleGreen = 0, hiddenColor = false;
  for (let i = 0; i < pixels.length; i += 3) {
    // Transparent pixels carry zero RGB. Only the central green strip was shown.
    if (pixels[i] || pixels[i + 2]) hiddenColor = true;
    if (pixels[i + 1]) visibleGreen++;
  }
  expect(hiddenColor).toBe(false);
  expect(visibleGreen).toBeGreaterThan(100_000);
});
