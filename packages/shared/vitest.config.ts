import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `pnpm test` runs every package at once and templates' PDF tests are the long pole:
    // this package's fast tests need few workers, so they don't starve templates and web.
    maxWorkers: "20%",
  },
});
