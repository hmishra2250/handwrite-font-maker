import { readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { expect, test, type Page } from "@playwright/test";
import { choices } from "../../lib/cards/options";

const EXAMPLE = path.resolve(__dirname, "../../public/example.jpg");
const paper = (page: Page) => page.getByRole("textbox", { name: "Type here to see your handwriting", exact: true });
const fontName = (page: Page) => page.getByRole("textbox", { name: "Name of the font", exact: true });

async function makeFont(page: Page) {
  await page.goto("/make/");
  await page.getByLabel("Choose a photo", { exact: true }).locator("visible=true").first().setInputFiles(EXAMPLE);
  await expect(paper(page)).toBeVisible({ timeout: 90_000 });
}

async function backup(page: Page) {
  await page.getByRole("button", { name: "Save a backup", exact: true }).click();
  await expect(page.getByText(/a picture of the ink on your page .* and the text you typed/)).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download backup", exact: true }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.handwriting$/);
  return file;
}

async function openBackup(page: Page, file: Parameters<import("@playwright/test").FileChooser["setFiles"]>[0]) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Open a backup", exact: true }).click(),
  ]);
  await chooser.setFiles(file);
}

test("a saved font can be reused and its backup restores on another device without a new scan", async ({ page, browser, baseURL }, info) => {
  await makeFont(page);
  await fontName(page).fill("Keepsake");
  await paper(page).fill("A note for tomorrow.");
  await expect(page.getByText("Saved in this browser", { exact: true }).locator("visible=true")).toBeVisible();
  const file = await backup(page), filePath = await file.path();
  const packed = JSON.parse(gunzipSync(readFileSync(filePath)).toString("utf8"));
  expect(packed.handwriting).toBe(1);
  expect(packed.work.project.name).toBe("Keepsake");
  expect(packed.work.project.letters.length).toBeGreaterThan(0);
  expect(packed.work.pages.length).toBeGreaterThan(0);
  expect(packed.work.text).toBe("A note for tomorrow.");

  await page.goto("/");
  await page.getByRole("link", { name: "Open saved fonts", exact: true }).click();
  await page.getByRole("button", { name: "Keepsake", exact: true }).click();
  await expect(fontName(page)).toHaveValue("Keepsake");
  await expect(paper(page)).toHaveValue("A note for tomorrow.");
  const savedURL = page.url();
  await page.reload();
  await expect(paper(page)).toHaveValue("A note for tomorrow.");
  expect(page.url()).toBe(savedURL);

  const fresh = await browser.newContext({
    baseURL,
    viewport: page.viewportSize(),
    isMobile: info.project.use.isMobile,
    hasTouch: info.project.use.hasTouch,
  });
  try {
    const restored = await fresh.newPage();
    await restored.goto("/make/");
    await expect(restored.getByRole("button", { name: "Keepsake", exact: true })).toHaveCount(0);
    await openBackup(restored, { name: "damaged.handwriting", mimeType: "application/octet-stream", buffer: Buffer.from("damaged backup") });
    await expect(restored.getByRole("alert").filter({ hasText: "Couldn’t open this file" })).toBeVisible();
    await openBackup(restored, filePath);
    await expect(fontName(restored)).toHaveValue("Keepsake");
    await expect(paper(restored)).toHaveValue("A note for tomorrow.");
    await expect(restored.getByText("Saved in this browser", { exact: true }).locator("visible=true")).toBeVisible();
    await restored.goto("/make/");
    await restored.getByRole("button", { name: "Keepsake", exact: true }).click();
    await expect(paper(restored)).toHaveValue("A note for tomorrow.");
    if (choices.includes("letter")) {
      await restored.goto("/make/?card=1&design=letter");
      await expect(restored.getByText(/make your handwriting from a photo, then|make one below, then/)).toBeVisible();
      await openBackup(restored, filePath);
      const editor = restored.locator(".card-editor");
      await expect(editor.getByRole("radio", { name: "Love letter", exact: true })).toBeChecked();
      await expect(editor.getByText("Font saved in this browser")).toBeVisible();
      await editor.locator("#card-message").fill("Only on this card");
      await editor.getByRole("button", { name: "Save a backup", exact: true }).click();
      const [project] = await Promise.all([
        restored.waitForEvent("download"),
        editor.getByRole("button", { name: "Download backup", exact: true }).click(),
      ]);
      expect(gunzipSync(readFileSync(await project.path())).toString("utf8")).not.toContain("Only on this card");
      await expect(editor.locator("#card-message")).toHaveValue("Only on this card");
    }
  } finally {
    await fresh.close();
  }

  // Opening an older backup preserves edits made since it was downloaded.
  await paper(page).fill("This newer note must stay.");
  await expect(page.getByText("Saved in this browser", { exact: true }).locator("visible=true")).toBeVisible();
  await page.getByRole("button", { name: "All fonts", exact: true }).click();
  await openBackup(page, filePath);
  await expect(fontName(page)).toHaveValue("Keepsake 2");
  await expect(paper(page)).toHaveValue("A note for tomorrow.");
  await expect(page.getByText("Saved in this browser", { exact: true }).locator("visible=true")).toBeVisible();
  await page.getByRole("button", { name: "All fonts", exact: true }).click();
  await expect(page.getByRole("button", { name: "Keepsake 2", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Keepsake", exact: true }).click();
  await expect(paper(page)).toHaveValue("This newer note must stay.");
});

test("when browser storage is unavailable the font can still be backed up", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", { configurable: true, get: () => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    } });
  });
  await makeFont(page);
  await expect(page.getByRole("alert").filter({ hasText: "This browser" })).toContainText("This browser could not save your font.");
  const file = await backup(page);
  const packed = JSON.parse(gunzipSync(readFileSync(await file.path())).toString("utf8"));
  expect(packed.work.project.letters.length).toBeGreaterThan(0);
  expect(packed.work.pages.length).toBeGreaterThan(0);
});
