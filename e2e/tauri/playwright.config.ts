import { defineConfig } from "@playwright/test";

/**
 * Tier 2 has its own config: it drives the built app, so it must not start the
 * `next dev` server the browser suites use, and one tauri-driver port means one
 * worker.
 */
export default defineConfig({
  testDir: ".",
  outputDir: "../test-results/tauri",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  forbidOnly: !!process.env.CI,
  expect: { timeout: 20_000 },
  reporter: [["list"], ["html", { outputFolder: "../playwright-report/tauri", open: "never" }]],
});
