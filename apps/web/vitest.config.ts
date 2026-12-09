import path from "node:path";
import { defineConfig } from "vitest/config";

// Unit tests for pure web modules and server-rendered markup (no DOM). End-to-end tests live in e2e/ (Playwright).
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "node",
    include: ["**/*.test.ts", "**/*.test.tsx"],
    exclude: ["node_modules/**", ".next/**", "e2e/**"],
  },
});
