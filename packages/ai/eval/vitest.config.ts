import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `pnpm eval:ai` (eval/run.eval.ts) and `pnpm eval:tailor` (eval/tailor.eval.ts): real model calls, never part of `pnpm test`.
export default defineConfig({
  resolve: {
    alias: { "server-only": fileURLToPath(new URL("../src/server-only-stub.ts", import.meta.url)) },
  },
  test: {
    environment: "node",
    root: fileURLToPath(new URL("..", import.meta.url)),
    include: ["eval/*.eval.ts"],
    testTimeout: 6 * 60 * 60 * 1000,
    silent: false,
  },
});
