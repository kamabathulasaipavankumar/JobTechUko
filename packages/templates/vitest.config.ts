import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // `pnpm test` runs every package at once. With the default (one worker per core in each
    // package) the CPU was oversubscribed about 4x and the first PDF render in a file
    // (react-pdf, fonts and unpdf warming up) hit the 5 s timeout. Half the cores here,
    // the rest for web, ai and shared: together about one worker per core. Alone this
    // package is only ~10% slower with half the workers (68 s -> 76 s on a 12-thread laptop).
    maxWorkers: "50%",
  },
});
