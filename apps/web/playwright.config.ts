import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// E2E credentials for the dedicated test account (gitignored; see .env.test.example).
if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");

const PORT = 3100; // separate from `pnpm dev` (3000), so both can run at once

export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1, // one shared test account: keep runs sequential
  retries: 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Use the locally installed Chrome: no browser download needed.
    channel: "chrome",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
  },
  projects: [{ name: "chrome-desktop", use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // Production build: catches what users would hit (not dev-only behaviour).
    command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
