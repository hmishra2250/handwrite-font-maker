import path from "node:path";
import { readFileSync } from "node:fs";
import { expect, test, type Download, type Page } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { CARDS, CREDIT, PHOTO, PRINT, REMEMBER, STORY } from "../../lib/cards/options";

const EXAMPLE = path.resolve(__dirname, "../../public/example.jpg");
const card = (page: Page) => page.getByRole("dialog", { name: "Make a card", exact: true });
const message = (page: Page) => card(page).getByRole("textbox", { name: "Your message", exact: true });
const save = (page: Page) => card(page).getByRole("button", { name: "Save image", exact: true });
const preview = (page: Page) => card(page).locator('canvas[aria-label^="Card preview"]');

/** Capture goes through the same photo reader as a visitor's first font. */
async function makeFont(page: Page) {
  await page.goto("/make/");
  await page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first().setInputFiles(EXAMPLE);
  await expect(page.getByRole("textbox", { name: "Type here to see your handwriting" })).toBeVisible({ timeout: 90_000 });
  await expect(page).toHaveURL(/\/make\/#./);
}

async function openCard(page: Page) {
  await page.getByRole("button", { name: "Make a card", exact: true }).click();
  await expect(card(page)).toBeVisible();
}

async function imageFile(page: Page): Promise<Download> {
  await expect(save(page)).toBeEnabled();
  const [file] = await Promise.all([page.waitForEvent("download"), save(page).click()]);
  expect(file.suggestedFilename()).toMatch(/^handwriting-[a-z-]+-(post|story)\.png$/);
  return file;
}

async function sameImageAsPreview(page: Page, file: Download, height: number) {
  const bytes = readFileSync(await file.path());
  const expected = Buffer.from(await preview(page).evaluate((c: HTMLCanvasElement) => c.toDataURL("image/png").split(",")[1]), "base64");
  const [actual, shown] = await Promise.all([
    sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    sharp(expected).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
  ]);
  expect(actual.info).toMatchObject({ width: 1080, height, channels: 4 });
  expect(Buffer.compare(actual.data, shown.data)).toBe(0);
  for (const [x, y] of [[0, 0], [1079, 0], [0, height - 1], [1079, height - 1]]) {
    expect(actual.data[(y * 1080 + x) * 4 + 3]).toBe(255);
  }
}

/** Includes same-origin requests so words cannot accidentally escape through an application URL. */
function watchPrivateDraft(page: Page, origin: string, sentinel: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(origin) && !/^(blob|data):/.test(r.url())) errors.push(`Unexpected request to ${r.url()}`);
    if ([r.url(), decodeURIComponent(r.url()), r.postData() ?? ""].some((s) => s.includes(sentinel))) errors.push("The draft appeared in a network request");
  });
  return errors;
}

test.describe("cards in your handwriting", () => {
  test.skip(!CARDS, "cards are disabled in this build");

  test("card entry survives offline capture and exports the exact preview", async ({ page, context, baseURL }) => {
    const sentinel = "LocalCardDraft729";
    const errors = watchPrivateDraft(page, baseURL!, sentinel);
    const ready = Promise.all(["reader", "reader2", "cutter", "styles"].map((name) => page.waitForResponse((r) => r.url().endsWith(`/${name}.bin`))));
    await page.goto("/make/?card=1");
    await ready;
    await page.waitForLoadState("networkidle");
    await expect(page).not.toHaveURL(/[?&]card=/);
    await context.setOffline(true);
    await page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first().setInputFiles(EXAMPLE);
    await expect(card(page)).toBeVisible({ timeout: 90_000 });
    await expect(message(page)).toHaveValue("");
    await message(page).fill(sentinel);
    await sameImageAsPreview(page, await imageFile(page), 1350);
    expect(page.url()).not.toContain(sentinel);
    expect(errors).toEqual([]);
  });

  test("pressing Escape again and again loses neither the card nor the app", async ({ page }) => {
    await makeFont(page);
    await openCard(page);
    await message(page).fill("Thank you for Sunday.");
    for (let i = 0; i < 12; i++) await page.keyboard.press("Escape");
    const discard = page.getByRole("button", { name: "Discard", exact: true });
    await page.waitForTimeout(300);
    if (await discard.isVisible()) await page.getByRole("button", { name: "Keep editing", exact: true }).click();
    await expect(message(page)).toHaveValue("Thank you for Sunday.");
    await message(page).fill("Thank you for Monday.");
    await imageFile(page);
  });

  test("card edits and cancelled Back preserve both the draft and the original paper", async ({ page }) => {
    await makeFont(page);
    const paper = page.getByRole("textbox", { name: "Type here to see your handwriting" });
    await paper.fill("Keep this on paper");
    await openCard(page);
    await card(page).getByRole("button", { name: "Use text from paper", exact: true }).click();
    await expect(message(page)).toHaveValue("Keep this on paper");
    await message(page).fill("Tea at six?\nBring the cake.");
    await card(page).getByRole("radio", { name: "Just because", exact: true }).check();
    await card(page).getByRole("radio", { name: "Birthday", exact: true }).check();
    await expect(message(page)).toHaveValue("Tea at six?\nBring the cake.");
    await page.goBack();
    await page.getByRole("button", { name: "Keep editing", exact: true }).click();
    await expect(message(page)).toHaveValue("Tea at six?\nBring the cake.");
    await page.goBack();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(card(page)).toBeHidden();
    await expect(paper).toHaveValue("Keep this on paper");
    await page.goForward();
    await expect(card(page)).toBeHidden();
    await expect(paper).toHaveValue("Keep this on paper");
  });

  test("unsupported characters and overlong messages remain editable and cannot be exported", async ({ page }) => {
    await makeFont(page);
    await openCard(page);
    await message(page).fill("Hi 🦄");
    await expect(save(page)).toBeDisabled();
    await expect(card(page).getByText(/Replace these characters/)).toBeVisible();
    await expect(message(page)).toHaveValue("Hi 🦄");
    const long = "a".repeat(281);
    await message(page).fill(long);
    await expect(card(page).getByText(/Shorten by 1 character/)).toBeVisible();
    await expect(message(page)).toHaveValue(long);
    await expect(save(page)).toBeDisabled();
    await message(page).fill("Tea at six?");
    await expect(save(page)).toBeEnabled();
  });

  test("a saved handwriting opens a blank note and another card needs no second capture", async ({ page }) => {
    await makeFont(page);
    await page.getByRole("button", { name: "All fonts", exact: true }).click();
    const started = Date.now();
    await page.getByRole("button", { name: /^Write a note with / }).click();
    await expect(message(page)).toHaveValue("");
    await card(page).getByRole("radio", { name: "Just because", exact: true }).check();
    await message(page).fill("Tea at six?");
    if (CREDIT) {
      const credit = card(page).getByRole("checkbox", { name: /Made with/ });
      await expect(credit).not.toBeChecked();
      await credit.check();
    }
    await sameImageAsPreview(page, await imageFile(page), 1350);
    expect(Date.now() - started).toBeLessThan(30_000);
    await card(page).getByRole("button", { name: "Write another", exact: true }).click();
    await page.getByRole("button", { name: "Keep editing", exact: true }).click();
    await expect(message(page)).toHaveValue("Tea at six?");
    await card(page).getByRole("button", { name: "Write another", exact: true }).click();
    await page.getByRole("button", { name: "Start another", exact: true }).click();
    await expect(message(page)).toHaveValue("");
    await expect(save(page)).toBeDisabled();
    if (CREDIT) await expect(card(page).getByRole("checkbox", { name: /Made with/ })).not.toBeChecked();
    await message(page).fill("See you tomorrow!");
    await imageFile(page);
    await card(page).getByRole("button", { name: "Back to font", exact: true }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await openCard(page);
    await expect(message(page)).toHaveValue("");
    await expect(card(page).getByRole("radio", { name: REMEMBER ? "Just because" : "Thank you", exact: true })).toBeChecked();
    await card(page).getByRole("button", { name: "Back to font", exact: true }).click();
    await page.getByRole("button", { name: "All fonts", exact: true }).click();
    await page.getByRole("button", { name: /^Delete / }).click();
    await expect(page.getByRole("button", { name: "Bring it back" })).toBeVisible();
    expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("card-design-")))).toEqual([]);
  });

  test("a postcard requires a photo and a rejected replacement preserves the valid image", async ({ page }) => {
    test.skip(!PHOTO, "photo postcards are disabled in this build");
    await makeFont(page);
    await openCard(page);
    await card(page).getByRole("radio", { name: "Photo postcard", exact: true }).check();
    await message(page).fill("Our first trip.");
    await expect(save(page)).toBeDisabled();
    const photo = await sharp({ create: { width: 160, height: 90, channels: 3, background: "#dc3829" } }).png().toBuffer();
    await card(page).getByLabel("Choose photo", { exact: true }).setInputFiles({ name: "trip.png", mimeType: "image/png", buffer: photo });
    await expect(save(page)).toBeEnabled();
    const before = await preview(page).evaluate((c: HTMLCanvasElement) => c.toDataURL());
    await card(page).getByLabel("Replace photo", { exact: true }).setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not an image") });
    await expect(card(page).getByRole("alert")).toHaveText("Choose a JPG, PNG or WebP up to 30 MB and 50 MP.");
    await expect(save(page)).toBeEnabled();
    expect(await preview(page).evaluate((c: HTMLCanvasElement) => c.toDataURL())).toBe(before);
    await card(page).getByRole("radio", { name: "Just because", exact: true }).check();
    await card(page).getByRole("radio", { name: "Photo postcard", exact: true }).check();
    await expect(message(page)).toHaveValue("Our first trip.");
    await sameImageAsPreview(page, await imageFile(page), 1350);
    await card(page).getByRole("button", { name: "Remove photo", exact: true }).click();
    await expect(save(page)).toBeDisabled();
  });

  test("story exports retain the message and match the on-screen bitmap", async ({ page }) => {
    test.skip(!STORY, "story images are disabled in this build");
    await makeFont(page);
    await openCard(page);
    await message(page).fill("Thank you, Jo!\nSee you soon.");
    await card(page).getByRole("radio", { name: "Story", exact: true }).check();
    await sameImageAsPreview(page, await imageFile(page), 1920);
    await card(page).getByRole("radio", { name: "Birthday", exact: true }).check();
    await expect(message(page)).toHaveValue("Thank you, Jo!\nSee you soon.");
    await sameImageAsPreview(page, await imageFile(page), 1920);
    await card(page).getByRole("radio", { name: "Post", exact: true }).check();
    await sameImageAsPreview(page, await imageFile(page), 1350);
  });

  test("cancelling the share sheet keeps the draft and never starts a download", async ({ page }) => {
    await page.addInitScript(() => {
      const record = window as Window & { cardShare?: { names: string[]; types: string[]; keys: string[] }[] };
      record.cardShare = [];
      Object.defineProperty(navigator, "canShare", { configurable: true, value: (data: ShareData) => !!data.files?.length });
      Object.defineProperty(navigator, "share", { configurable: true, value: async (data: ShareData) => {
        record.cardShare!.push({ names: (data.files ?? []).map(f => f.name), types: (data.files ?? []).map(f => f.type), keys: Object.keys(data) });
        if (record.cardShare!.length === 1) throw new DOMException("Sharing cancelled", "AbortError");
        throw new DOMException("Sharing blocked", "NotAllowedError");
      } });
    });
    let downloads = 0;
    page.on("download", () => downloads++);
    await makeFont(page);
    await openCard(page);
    await message(page).fill("A little note for Jo.");
    await expect(save(page)).toBeEnabled();
    const share = card(page).getByRole("button", { name: "Share", exact: true });
    await share.click();
    await expect(share).toBeEnabled();
    const calls = await page.evaluate(() => (window as Window & { cardShare?: unknown[] }).cardShare);
    expect(calls).toEqual([{ names: ["handwriting-garden-post.png"], types: ["image/png"], keys: ["files"] }]);
    expect(downloads).toBe(0);
    await expect(message(page)).toHaveValue("A little note for Jo.");
    await expect(card(page).getByText("Share sheet closed.", { exact: true })).toBeHidden();
    await share.click();
    await expect(card(page).getByText("Couldn’t share. Save the image instead.")).toBeVisible();
    expect(downloads).toBe(0);
    await imageFile(page);
    expect(downloads).toBe(1);
  });

  test("printing a card never reveals the paper behind it", async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "PDF page checks use desktop Chromium");
    await makeFont(page);
    const paper = page.getByRole("textbox", { name: "Type here to see your handwriting" });
    await paper.fill(Array.from({ length: 95 }, (_, i) => `PrivatePaper${i} stays behind the card.`).join("\n"));
    await openCard(page);
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".desk")).toBeHidden();
    await expect(page.locator("#card-print")).toBeVisible();
    expect(await page.evaluate(() => document.body.innerText)).not.toContain("PrivatePaper");
    await page.emulateMedia({ media: "screen" });
    await message(page).fill("A little note for Jo.");
    await expect(save(page)).toBeEnabled();
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".desk")).toBeHidden();
    expect(await page.evaluate(() => document.body.innerText)).not.toContain("PrivatePaper");
    if (PRINT) {
      const pdf = await PDFDocument.load(await page.pdf({ format: "A4", printBackground: true }));
      expect(pdf.getPageCount()).toBe(1);
    }
    await page.emulateMedia({ media: "screen" });
    await expect(message(page)).toHaveValue("A little note for Jo.");
    await card(page).getByRole("button", { name: "Back to font", exact: true }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await page.emulateMedia({ media: "print" });
    expect(await page.evaluate(() => document.body.innerText)).toContain("PrivatePaper0");
    const paperPdf = await PDFDocument.load(await page.pdf({ format: "A4", printBackground: true }));
    expect(paperPdf.getPageCount()).toBeGreaterThan(1);
  });

  test("a discarded card is absent from local storage, project data and the URL", async ({ page, baseURL }) => {
    const sentinel = "PrivateCardDraft816";
    const errors = watchPrivateDraft(page, baseURL!, sentinel);
    await makeFont(page);
    await openCard(page);
    await message(page).fill(sentinel);
    await expect(save(page)).toBeEnabled();
    await card(page).getByRole("button", { name: "Back to font", exact: true }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    const stored = await page.evaluate(async () => {
      const local = Object.entries(localStorage), session = Object.entries(sessionStorage);
      const works = await new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open("handwriting", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result, transaction = db.transaction("work"), request = transaction.objectStore("work").getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
          transaction.oncomplete = () => db.close();
        };
      });
      return JSON.stringify({ local, session, works, history: history.state, href: location.href });
    });
    expect(stored).not.toContain(sentinel);
    expect(errors).toEqual([]);
  });
});
