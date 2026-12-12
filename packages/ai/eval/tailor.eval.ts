import { it } from "vitest";
import { runTailorEval } from "./tailor";

// Entry point for `pnpm eval:tailor` (vitest is the TypeScript runner here; this isn't a unit test).
it("tailoring eval", async () => {
  const env = process.env;
  const { dir } = await runTailorEval({
    runs: Number(env.EVAL_RUNS ?? 2),
    delayMs: Number(env.EVAL_DELAY_MS ?? 65_000),
    fake: env.EVAL_FAKE === "1",
    log: (line) => console.log(line),
  });
  console.log(`Report: ${dir}/tailor-report.md`);
});
