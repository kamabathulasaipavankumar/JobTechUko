import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// E2E credentials for the dedicated test account (gitignored; see .env.test.example).
if (existsSync(".env.test.local")) process.loadEnvFile(".env.test.local");

/**
 * E2E never calls a real AI provider (Groq/Gemini): it would cost money and
 * flake. These win over apps/web/.env.local (Playwright passes them to the
 * server process, and Next never overrides variables already set), so the
 * fake provider answers every AI call with each task's schema-valid `fake()`.
 */
export const E2E_AI_ENV = Object.freeze({
  AI_ENABLED: "true",
  AI_PROVIDER: "fake",
  GROQ_API_KEY: "",
  GEMINI_ENABLED: "false",
  GEMINI_API_KEY: "",
});

// A different value in the shell or .env.test.local is a mistake: refuse to run.
for (const [key, value] of Object.entries(E2E_AI_ENV)) {
  const current = process.env[key];
  if (current !== undefined && current !== value) {
    throw new Error(`E2E must use the fake AI provider: ${key} is "${current}", expected "${value}". Fix .env.test.local or your shell.`);
  }
}

// Only the throwaway local stack may exercise the Google entry point.
// The browser spec intercepts authorization before it reaches Supabase.
const localStack = process.env.E2E_LOCAL_URL;
const testGoogle = localStack && ["localhost", "127.0.0.1"].includes(new URL(localStack).hostname);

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
  projects: [
    {
      name: "chrome-desktop",
      testIgnore: /\.(screens|video)\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: "chrome", viewport: { width: 1440, height: 900 } },
    },
    // Review screenshots (*.screens.spec.ts), kept out of the pass/fail run: CI runs this
    // project in its own step (continue-on-error) and uploads SCREENSHOTS_DIR as an artifact.
    { name: "screens", testMatch: /\.screens\.spec\.ts$/, use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    // The landing demo video (demo-video.video.spec.ts): CI job `demo-video`, branch refresh-landing only.
    { name: "demo-video", testMatch: /\.video\.spec\.ts$/, use: { ...devices["Desktop Chrome"], channel: "chrome" } },
  ],
  webServer: {
    // Production build: catches what users would hit (not dev-only behaviour).
    command: `pnpm exec next build && pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { ...E2E_AI_ENV, JOBS_ENABLED: "true", GOOGLE_AUTH_ENABLED: testGoogle ? "true" : "false" },
    // Always start our own server: a server started elsewhere on this port
    // could have real AI keys. (Each run rebuilds; that's the price of the guarantee.)
    reuseExistingServer: false,
    timeout: 300_000,
    stdout: "pipe",
    stderr: "pipe",
  },
});
