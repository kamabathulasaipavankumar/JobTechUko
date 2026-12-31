import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // `server-only` throws outside a React Server environment; tests are server code.
    alias: { "server-only": fileURLToPath(new URL("./src/server-only-stub.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "eval/**/*.test.ts"],
    // `pnpm test` runs every package at once and templates' PDF tests are the long pole:
    // this package's tests need few workers, so they don't starve templates and web.
    maxWorkers: "20%",
  },
});
