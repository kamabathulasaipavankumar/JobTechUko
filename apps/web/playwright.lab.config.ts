import { defineConfig } from "@playwright/test";

// Intentionally separate from the production-build CI server. No signed-in fixtures.
export default defineConfig({
  testDir: "./e2e",
  testMatch: "design-lab.screens.spec.ts",
  projects: [{ name: "design-lab" }],
  workers: 1,
  use: { channel: "chrome", baseURL: "http://127.0.0.1:3197" },
  webServer: {
    command: "pnpm exec next dev --hostname 127.0.0.1 --port 3197",
    url: "http://127.0.0.1:3197/design-lab",
    reuseExistingServer: false,
    env: {
      AI_PROVIDER: "fake", AI_ENABLED: "false", GROQ_API_KEY: "", GEMINI_API_KEY: "",
      NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3197",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_lab",
    },
  },
});
