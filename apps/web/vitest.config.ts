import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure web modules and server-rendered markup (no DOM). End-to-end tests live in e2e/ (Playwright).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", ".next/**", "e2e/**"],
    // `pnpm test` runs every package at once; the default (one worker per core, in each
    // package) oversubscribed the CPU about 4x and the first PDF render in a file hit the
    // 5 s timeout. A quarter of the cores here, most for templates (the long pole).
    maxWorkers: "25%",
  },
});
