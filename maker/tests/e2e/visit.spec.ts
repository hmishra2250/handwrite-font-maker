import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";

const EXAMPLE = path.resolve(__dirname, "../../public/example.jpg");
/** What a visitor must never meet: errors on the page, and requests to anyone but this site. */
function watch(page: Page, baseURL: string) {
  const bad: string[] = [];
  page.on("pageerror", (e) => bad.push(e.message));
  page.on("console", (m) => m.type() === "error" && bad.push(m.text()));
  page.on("request", (r) => !r.url().startsWith(baseURL) && !/^(data|blob):/.test(r.url()) && bad.push(`asked ${r.url()}`));
  return bad;
}
const choose = (page: Page, file: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0]) => page.getByLabel("Choose a photo").locator("visible=true").or(page.locator("input[type=file]")).first().setInputFiles(file);

/** Waits for the font and saves it. */
async function download(page: Page) {
  await expect(page).toHaveURL(/\/make\/#./, { timeout: 90_000 });
  await expect(page.getByLabel("Type here to see your handwriting")).toBeVisible();
  // On a phone the parts of the page are tabs, on a computer they stand side by side.
  await page.getByRole("button", { name: "Download", exact: true }).or(page.getByRole("tab", { name: /download/i })).locator("visible=true").first().click();
  return (await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download font" }).click()]))[0];
}

test("a photo becomes a font that can be downloaded, and nothing leaves the device", async ({ page, baseURL }) => {
  const bad = watch(page, baseURL!);
  await page.goto("/make/");
  await choose(page, EXAMPLE);
  const file = await download(page);
  expect(file.suggestedFilename()).toMatch(/\.ttf$/);
  const bytes = readFileSync(await file.path());
  // The browser itself takes the file for a font, and it has the letters of the photo.
  const wide = await page.evaluate(async (b) => {
    const face = await new FontFace("test-of-the-download", Uint8Array.from(atob(b), (c) => c.charCodeAt(0))).load();
    document.fonts.add(face);
    const at = document.createElement("canvas").getContext("2d")!;
    return ["quick", "WXYZ", "0123", "?!&"].map((s) => ["100px test-of-the-download, monospace", "100px monospace"].map((f) => ((at.font = f), at.measureText(s).width)));
  }, bytes.toString("base64"));
  for (const [ours, plain] of wide) expect(Math.abs(ours - plain)).toBeGreaterThan(1);
  expect(bad).toEqual([]);
});

test("in a saved picture, letters take turns from one word to the next", async ({ page }) => {
  await page.goto("/make/");
  await choose(page, EXAMPLE);
  const paper = page.getByLabel("Type here to see your handwriting");
  await expect(paper).toBeVisible({ timeout: 90_000 });
  await paper.fill("the the");
  await page.getByLabel("Paper", { exact: true }).selectOption("Plain paper");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as picture" }).click()]);
  // Both words by their columns of ink. The widest gap is the space between them.
  const { data, info } = await sharp(await file.path()).greyscale().raw().toBuffer({ resolveWithObject: true }), ink = (x: number) => Array.from({ length: info.height }, (_, y) => data[(y * info.width + x) * info.channels] < 128);
  const columns = Array.from({ length: info.width }, (_, x) => ink(x)), inked = columns.flatMap((c, x) => (c.includes(true) ? [x] : [])), gaps = inked.slice(1).map((x, i) => x - inked[i]), at = gaps.indexOf(Math.max(...gaps));
  const first = inked[0], second = inked[at + 1], wide = inked[at] - first, all = columns.flat().filter(Boolean).length;
  let other = 0;
  for (let x = 0; x <= wide; x++) other += columns[first + x].filter((dark, y) => dark !== !!columns[second + x]?.[y]).length;
  expect(other / all).toBeGreaterThan(0.1);
});

for (const from of ["/make/", "/"]) test(`a photo becomes a font without the internet, once ${from} is open`, async ({ page, context }) => {
  const loaded = Promise.all(["reader", "reader2", "cutter", "styles"].map((f) => page.waitForResponse((r) => r.url().endsWith(`/${f}.bin`))));
  await page.goto(from);
  await loaded;
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await choose(page, EXAMPLE);
  expect((await download(page)).suggestedFilename()).toMatch(/\.ttf$/);
});

test("the start page fetches the app ahead, and no page that nobody opened", async ({ page }) => {
  const pages = new Set<string>();
  page.on("request", (r) => {
    const at = new URL(r.url()).pathname.replace(/__next.*/, "");
    if (r.resourceType() === "fetch" && at.endsWith("/")) pages.add(at);
  });
  await page.goto("/");
  for (const link of await page.locator("footer a").all()) await link.scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  expect([...pages]).toEqual(["/make/"]);
});

test("the font is still there after closing the page", async ({ page }) => {
  await page.goto("/make/");
  await choose(page, EXAMPLE);
  await expect(page).toHaveURL(/\/make\/#./, { timeout: 90_000 });
  await expect(page.getByLabel("Type here to see your handwriting")).toBeVisible();
  await expect(page.getByText("Saved in this browser", { exact: true })).toBeVisible();
  await page.goto("/make/");
  await expect(page.getByRole("button", { name: /^Delete/ })).toBeVisible();
});

test("an empty page is no dead end", async ({ page }) => {
  await page.goto("/make/");
  const blank = await page.evaluate(async () => {
    const c = new OffscreenCanvas(1200, 900), g = c.getContext("2d")!;
    g.fillStyle = "#e9e6df";
    g.fillRect(0, 0, 1200, 900);
    return btoa(String.fromCharCode(...new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.7 })).arrayBuffer())));
  });
  await choose(page, { name: "empty.jpg", mimeType: "image/jpeg", buffer: Buffer.from(blank, "base64") });
  await expect(page.getByText("Use another photo")).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(page.getByText("Choose a photo").locator("visible=true").first()).toBeVisible();
});

test("every page opens and every link on it leads somewhere", async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== "desktop", "the links are the same everywhere");
  const bad = watch(page, baseURL!), seen = new Set(["/"]), todo = ["/"], broken: string[] = [];
  while (todo.length) {
    const at = todo.pop()!;
    await page.goto(at, { waitUntil: "load" });
    expect(await page.locator("h1").count(), at).toBe(1);
    for (const href of await page.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => (a as HTMLAnchorElement).href))) {
      const url = new URL(href);
      if (!href.startsWith(baseURL!) || seen.has(url.pathname)) continue;
      seen.add(url.pathname);
      const answer = await request.get(url.pathname, { maxRedirects: 0 });
      if (answer.status() !== 200) broken.push(`${at} -> ${url.pathname} ${answer.status()}`);
      else if (/html/.test(answer.headers()["content-type"])) todo.push(url.pathname);
    }
  }
  expect(broken).toEqual([]);
  expect(seen.size).toBeGreaterThan(15);
  expect(bad).toEqual([]);
});

test("without paper, only the words are in the saved picture, in white too", async ({ page }) => {
  await page.goto("/make/");
  await choose(page, EXAMPLE);
  const words = page.getByLabel("Type here to see your handwriting"), paper = page.getByLabel("Paper", { exact: true }), white = page.getByLabel("white", { exact: true });
  await expect(words).toBeVisible({ timeout: 90_000 });
  await words.fill("\nfly high\njug\n");
  await expect(white).toHaveCount(0);
  await paper.selectOption("No paper");
  await white.check({ force: true });
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save as picture" }).click()]);
  const { data, info: { width, height, channels } } = await sharp(await file.path()).raw().toBuffer({ resolveWithObject: true });
  expect(channels).toBe(4);
  let [x0, y0, x1, y1] = [width, height, 0, 0], darkest = 255;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = (y * width + x) * 4;
    if (data[at + 3] < 200) continue;
    darkest = Math.min(darkest, data[at], data[at + 1], data[at + 2]);
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  expect(darkest).toBeGreaterThan(250);
  // Nothing is cut off, and the picture is hardly larger than the words: all four edges are clear, and close to the ink.
  for (const edge of [x0, y0, width - 1 - x1, height - 1 - y1]) { expect(edge).toBeGreaterThan(10); expect(edge).toBeLessThan(width / 6); }
  // White ink would be gone on white paper.
  await paper.selectOption("Plain paper");
  await expect(page.getByLabel("violet", { exact: true })).toBeChecked();
});
