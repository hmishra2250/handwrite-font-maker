import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import * as opentype from "opentype.js";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import sharp from "sharp";
import { choices, LAYERS } from "../../lib/cards/options";

async function download(page: Page, name: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name, exact: true }).click(),
  ]);
  return readFileSync(await file.path());
}

async function checkTransparent(bytes: Buffer) {
  const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true });
  expect(info.channels).toBe(4);
  const alpha = (await sharp(bytes).stats()).channels[3];
  expect(alpha.min).toBe(0);
  expect(alpha.max).toBeGreaterThan(100);
  expect(data[3]).toBe(0);
}

test("choose a collage before capture, reorder, change layout and export offline", async ({ page, context }) => {
  test.skip(!choices.includes("confetti") || !LAYERS);
  await page.goto("/");
  await page.getByText(/See \d+ more designs/).click();
  await page.getByRole("link", { name: "Make Year in colour" }).click();
  await expect(page.getByText(/make your handwriting from a photo, then|make one below, then/)).toBeVisible();
  await page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first().setInputFiles("public/example.jpg");
  const editor = page.locator(".card-editor");
  const design = (name: string) => editor.getByRole("radio", { name, exact: true });
  const save = editor.getByRole("button", { name: "Save image", exact: true });
  await expect(design("Year in colour")).toBeChecked({ timeout: 90_000 });
  await expect(page).not.toHaveURL(/design=|card=/);
  await expect(editor.locator("#card-message")).toHaveValue("");
  await context.setOffline(true);
  await editor.getByLabel("Photo layout").selectOption("2");
  await expect(editor.locator('input[name="design"]')).toHaveCount(6);
  await editor.getByLabel("Occasion", { exact: true }).selectOption("Invitations");
  await expect(editor.getByText(/No designs match/)).toBeVisible();
  await editor.getByRole("button", { name: "Reset", exact: true }).click();
  await editor.getByRole("button", { name: "View all (24)" }).click();
  await editor.locator("#card-message").fill("Tea at six?");
  const photos = await Promise.all(["red", "green", "blue", "yellow", "pink", "orange"].map(async background => ({
    name: background + ".png", mimeType: "image/png",
    buffer: await sharp({ create: { width: 320, height: 120, channels: 3, background } }).png().toBuffer(),
  })));
  await editor.getByLabel("Choose photos", { exact: true }).setInputFiles(photos);
  await expect(save).toBeEnabled();
  const third = editor.locator('[data-slot="2"]');
  const firstImage = () => editor.locator('[data-slot="0"] canvas').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await firstImage();
  const transfer = await page.evaluateHandle(bytes => {
    const files = new DataTransfer();
    files.items.add(new File([new Uint8Array(bytes)], "replacement.png", { type: "image/png" }));
    return files;
  }, [...photos[1].buffer]);
  await third.dispatchEvent("drop", { dataTransfer: transfer });
  await expect.poll(() => third.locator("canvas").evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(1, 1, 1, 1).data[1])).toBe(128);
  expect(await firstImage()).toBe(before);
  await editor.getByLabel("Photo 1 horizontal crop").press("End");
  await editor.getByRole("button", { name: "Move photo 1 later" }).click();
  await expect(editor.getByLabel("Photo 2 horizontal crop")).toHaveValue("100");
  await design("Photo postcard").check();
  await expect(editor.getByText(/5 extra photos/)).toBeVisible();
  await editor.getByText("Use in Canva or another editor", { exact: true }).click();
  await checkTransparent(await download(page, "Save transparent words"));
  const pdf = await PDFDocument.load(await download(page, "Save layered PDF"));
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).node.Resources()!.lookup(PDFName.of("XObject"), PDFDict).keys()).toHaveLength(3);
  await design("Just because").check();
  await expect(save).toBeEnabled();
  await design("Year in colour").check();
  await expect(editor.getByLabel("Photo 2 horizontal crop")).toHaveValue("100");
  await expect(editor.locator("#card-message")).toHaveValue("Tea at six?");
  expect(await editor.evaluate(e => e.scrollWidth - e.clientWidth)).toBe(0);
  await editor.getByRole("button", { name: "Remove photo 3" }).click();
  await expect(save).toBeDisabled();
  await editor.locator('[data-slot="4"]').dispatchEvent("drop", { dataTransfer: transfer });
  await expect.poll(() => editor.locator('[data-slot="4"] canvas').evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(1, 1, 1, 1).data[1])).toBe(128);
  await expect(save).toBeDisabled();
  await editor.getByLabel("Choose photo 3", { exact: true }).setInputFiles(photos[2]);
  await expect(save).toBeEnabled();
  await download(page, "Save image");
  await editor.getByRole("button", { name: "Write another" }).click();
  await editor.getByRole("button", { name: "Start another" }).click();
  await expect(editor.getByText("0 of 6 photos")).toBeVisible();
  await editor.getByRole("button", { name: "Back to font" }).click();
  await context.setOffline(false);
  await page.goto("/make/?card=1&design=letter");
  await page.getByRole("button", { name: /^Write a note with / }).click();
  await expect(design("Love letter")).toBeChecked();
  await expect(editor.locator("#card-message")).toHaveValue("");
});

test("portable font, transparent writing and printable labels leave the paper intact", async ({ page, context }) => {
  await page.goto("/make/");
  await page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first().setInputFiles("public/example.jpg");
  const paper = page.getByRole("textbox", { name: "Type here to see your handwriting" });
  await expect(paper).toBeVisible({ timeout: 90_000 });
  await context.setOffline(true);
  const words = "Jam\n\nFor Pat";
  await paper.fill(words);
  await page.getByRole("button", { name: "Use in Canva", exact: true }).click();
  const font = await download(page, "Download editable font (.ttf)");
  expect(opentype.parse(Uint8Array.from(font).buffer).charToGlyphIndex("J")).toBeGreaterThan(0);
  await checkTransparent(await download(page, "Save transparent words PNG"));
  await page.getByText("Print labels", { exact: true }).click();
  await expect(page.getByText(/2 labels · 1 page/)).toBeVisible();
  for (const [size, width] of [["a4", 595], ["letter", 612]] as const) {
    await page.getByLabel("Label paper size").selectOption(size);
    const pdf = await PDFDocument.load(await download(page, "Download labels PDF"));
    expect(pdf.getPageCount()).toBe(1);
    expect(Math.round(pdf.getPage(0).getWidth())).toBe(width);
    await expect(paper).toHaveValue(words);
  }
  await paper.fill("W".repeat(120));
  await expect(page.getByText(/Label 1 is too long/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Download labels PDF" })).toBeDisabled();
});
