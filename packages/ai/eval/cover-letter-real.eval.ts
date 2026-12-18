import path from "node:path";
import { expect, it } from "vitest";
import { createModels, generateStructured, parseAiConfig } from "../src";
import { coverLetterTask } from "../src/prompts/cover-letter";
import { coverLetterOptions, runCoverLetterEval } from "./cover-letter";
import { evalEnv, REPORTS_DIR } from "./run";

// Real Groq calls (cover letter only; extractions are fixed), never in CI. One pass per case by default.
it("evaluates synthetic cover letters with Groq", async () => {
  const { runs, delayMs, cases } = coverLetterOptions(process.env, { fake: false });
  const config = parseAiConfig({ ...evalEnv(), AI_ENABLED: "true", AI_PROVIDER: "groq", GEMINI_ENABLED: "false" });
  if (config.problem) throw new Error(config.problem);
  let calls = 0;
  const { total, report } = await runCoverLetterEval({
    runs, cases, fake: false,
    outDir: path.join(REPORTS_DIR, new Date().toISOString().replace(/[:.]/g, "-") + "-cover-letter"),
    generate: async input => {
      if (calls++ && delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
      return (await generateStructured({ task: coverLetterTask, input, models: createModels(config, coverLetterTask, input) })).data;
    },
    log: line => console.log(line),
  });
  console.log("Report: " + report);
  expect(total).toBe(0);
});
