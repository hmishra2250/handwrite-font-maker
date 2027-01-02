import { defineConfig } from "@playwright/test";

const port = Number(process.env.E2E_PORT ?? 3160);
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${port}`;

/** The tests run on the finished website in out/, because only there pages are fetched ahead and work offline: npm run build && npm run e2e */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL,
    // Uses the Chrome already on the machine. Set PW_CHANNEL="" to use Playwright's own Chromium.
    channel: process.env.PW_CHANNEL === "" ? undefined : (process.env.PW_CHANNEL ?? "chrome"),
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone-390", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: "phone-360", use: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : { command: `node tools/serve.mjs out ${port}`, url: baseURL, reuseExistingServer: false },
});
