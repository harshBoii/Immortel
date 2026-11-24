import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a running Immortel dev server (APP_URL, default http://127.0.0.1:3000)
 * plus a local "customer website" fixture on :4100 that embeds the Ask AI widget.
 * Needs QA_SITE_KEY and QA_COOKIE from `npx tsx scripts/qa-seed.ts`.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 240_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: process.env.APP_URL || "http://127.0.0.1:3000", locale: "en-IN", actionTimeout: 30_000, trace: "retain-on-failure", screenshot: "only-on-failure" },
  webServer: {
    command: "node e2e/fixture-site.mjs",
    url: "http://127.0.0.1:4100/health",
    reuseExistingServer: true,
    env: { QA_SITE_KEY: process.env.QA_SITE_KEY || "", APP_URL: process.env.APP_URL || "http://127.0.0.1:3000" },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], locale: "en-IN" } },
  ],
});
