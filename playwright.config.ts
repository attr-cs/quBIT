import { defineConfig } from "@playwright/test";

/**
 * Uses the browser Playwright already installed, and runs one worker because
 * these tests talk to a single shared local database.
 *
 * Needs the app and realtime service already running. Set E2E_BASE_URL when the
 * app is not on port 3200.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3200",
    trace: "retain-on-failure",
  },
});
