import { defineConfig } from "vitest/config";

// Integration tests against the LOCAL Supabase stack (`pnpm exec supabase start`).
// Run with `pnpm test:db` from the repo root; never part of `pnpm test`.
export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // One file at a time: tests share one database.
    fileParallelism: false,
  },
});
