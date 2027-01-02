import { readFileSync } from "node:fs";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { expect, test, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { layoutSheet } from "@/lib/sheet";
import type { Vec } from "@/lib/types";
import { photo, written } from "../sheet/picture";

/** Every way to a font, and everything one can do with it, at least once in a real browser. */
const EXAMPLE = path.resolve(__dirname, "../../public/example.jpg");
const words = (page: Page) => page.getByLabel("Type here to see your handwriting");
const ready = (page: Page) => expect(words(page)).toBeVisible({ timeout: 90_000 });
const choose = (page: Page) => page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first();
/** Opens a part of the page: a tab on a phone, and on a computer either a tab or something that is there anyway. */
const part = async (page: Page, name: RegExp) => { const tab = page.getByRole("tab", { name }).locator("visible=true").first(); if (await tab.count()) await tab.click(); };
async function make(page: Page) {
  await page.goto("/make/");
  await choose(page).setInputFiles(EXAMPLE);
  await ready(page);
}
async function draw(page: Page) {
  const r = (await page.locator("[data-pad]").boundingBox())!, at = (x: number, y: number): [number, number] => [r.x + r.width * x, r.y + r.height * y];
  await page.mouse.move(...at(0.4, 0.4));
  await page.mouse.down();
  await page.mouse.move(...at(0.5, 0.7), { steps: 6 });
  await page.mouse.up();
}
const save = async (page: Page, what: Locator) => (await Promise.all([page.waitForEvent("download"), what.click()]))[0];
async function sheetPhoto() {
  const [page] = layoutSheet("custom", "nlo"), round = Array.from({ length: 33 }, (_, i): Vec => [7 + 2 * Math.sin((i / 16) * Math.PI), 2 + 2 * Math.cos((i / 16) * Math.PI)]);
  const ways: Record<string, Vec[][]> = { n: [[[5, 4], [5, 0]], [[5, 3], [6, 4], [7.5, 4], [8, 3], [8, 0]]], l: [[[7, 7], [7, 0]]], o: [round] };
  const [rgba, width, height] = await photo(page, Object.entries(ways).flatMap(([c, s]) => written(page, page.cells.findIndex((x) => x.ch === c), s)), [[75, 50], [925, 75], [940, 1270], [50, 1250]]);
  return { name: "sheet.png", mimeType: "image/png", buffer: await sharp(Buffer.from(rgba.buffer), { raw: { width, height, channels: 4 } }).removeAlpha().png().toBuffer() };
}

test("a photo of a filled-in printed sheet becomes a font", async ({ page }) => {
  await page.goto("/make/");
  await choose(page).setInputFiles(await sheetPhoto());
  await ready(page);
});

test("the printed sheet can be saved as a PDF", async ({ page }) => {
  await page.goto("/sheet/");
  const file = await save(page, page.getByRole("button", { name: "Download the sheet as PDF" }));
  expect(readFileSync(await file.path()).toString("latin1", 0, 5)).toBe("%PDF-");
});

test("a page with a text of one's own becomes a font", async ({ page }) => {
  await page.goto("/make/");
  await page.getByLabel("Use a page you have already written").setInputFiles(EXAMPLE);
  await page.getByLabel("What the page says, line by line").fill("the quick brown fox jumps over the lazy dog\npack my box with five dozen liquor jugs\nA B C D E F G H I J K L M");
  await page.getByRole("button", { name: "Read the page" }).click();
  await ready(page);
});

test("letters written on the screen become a font", async ({ page }) => {
  await page.goto("/make/");
  await page.getByRole("button", { name: "Write on this screen" }).click();
  for (let i = 0; i < 4; i++) {
    await draw(page);
    await page.getByRole("button", { name: "Next", exact: true }).click();
    // Two taps in quick succession count as one.
    await page.waitForTimeout(450);
  }
  await page.getByRole("button", { name: /^Stop here/ }).click();
  await ready(page);
});

test("light, regular and bold, and the profile for the iPhone", async ({ page }) => {
  await make(page);
  await part(page, /download/i);
  expect((await save(page, page.getByRole("button", { name: "Download font", exact: true }).first())).suggestedFilename()).toMatch(/\.ttf$/);
  const zip = readFileSync(await (await save(page, page.getByRole("button", { name: "Light, regular and bold" }))).path()), names: string[] = [];
  for (let at = 0; zip.readUInt32LE(at) === 0x04034b50; ) {
    const long = zip.readUInt16LE(at + 26), from = at + 30 + long + zip.readUInt16LE(at + 28), size = zip.readUInt32LE(at + 18), body = zip.subarray(from, from + size), name = zip.toString("utf8", at + 30, at + 30 + long);
    names.push(name);
    if (name.endsWith(".ttf")) expect((zip.readUInt16LE(at + 8) ? inflateRawSync(body) : body).readUInt32BE(0)).toBe(0x00010000);
    at = from + size;
  }
  expect(names.filter((n) => /\.ttf$/.test(n))).toHaveLength(3);
  const profile = await save(page, page.getByRole("button", { name: /For iPhone and iPad/ }));
  expect(profile.suggestedFilename()).toMatch(/\.mobileconfig$/);
  expect(readFileSync(await profile.path(), "utf8")).toContain("com.apple.font");
});

test("a slider changes the font, and Undo and Redo take it back and forth", async ({ page }) => {
  await make(page);
  await part(page, /adjust/i);
  const weight = page.locator("#weight"), was = await weight.inputValue();
  await weight.focus();
  await page.keyboard.press("End");
  const now = await weight.inputValue();
  expect(now).not.toBe(was);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(weight).toHaveValue(was);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(weight).toHaveValue(now);
});

test("a letter can be written again and left out", async ({ page }) => {
  await make(page);
  await part(page, /letters/i);
  await page.getByRole("button", { name: /^the small letter q/ }).last().click();
  await page.getByRole("button", { name: "Write it on screen" }).click();
  await draw(page);
  await page.getByRole("button", { name: "Use this" }).click();
  await expect(page.getByText("You wrote this one on screen.")).toBeVisible();
  await page.getByRole("button", { name: /eave it out/ }).click();
  await expect(page.getByRole("button", { name: "Left out, use it again" })).toBeVisible();
});

test("on a small phone the writing comes first, and the page is no wider than the screen", async ({ page }, info) => {
  test.skip(info.project.name === "desktop", "about phones");
  for (const height of [664, 553]) {
    await page.setViewportSize({ width: page.viewportSize()!.width, height });
    if (height === 664) await make(page);
    await page.evaluate(() => scrollTo(0, 0));
    const box = (await words(page).boundingBox())!;
    expect(box.y).toBeLessThan(height / 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // What sets the writing comes after it in the order of reading and of the Tab key too.
    const after = await words(page).evaluate((w) => [...document.querySelectorAll('[role="tab"]')].filter((t) => (t as HTMLElement).offsetParent && !(w.compareDocumentPosition(t) & 4)).length);
    expect(after).toBe(0);
  }
});

test("offline, a photo can still be read after Stop", async ({ page, context }) => {
  const loaded = Promise.all(["reader", "reader2", "cutter", "styles"].map((name) => page.waitForResponse((r) => r.url().endsWith(`/${name}.bin`))));
  await page.goto("/make/");
  await loaded;
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await choose(page).setInputFiles(EXAMPLE);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await choose(page).setInputFiles(EXAMPLE);
  await ready(page);
});
