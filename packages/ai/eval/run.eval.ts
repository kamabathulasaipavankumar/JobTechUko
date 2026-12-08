import { it } from "vitest";
import { optionsFromEnv, rescore, runEval } from "./run";

// Entry point for `pnpm eval:ai` (vitest is the TypeScript runner here; this isn't a unit test).
it("AI eval", async () => {
  const { rescoreDir, ...options } = optionsFromEnv(process.env);
  if (rescoreDir) {
    const report = rescore(rescoreDir);
    console.log(`Re-scored ${report.runs.length} runs: ${rescoreDir}/report-rescored.md`);
    return;
  }
  const { dir } = await runEval({ ...options, log: (line) => console.log(line) });
  console.log(`Report: ${dir}/report.md`);
});
