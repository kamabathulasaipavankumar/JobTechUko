import path from "node:path";
import { expect, it } from "vitest";
import { createModels, generateStructured, parseAiConfig, type AiTask } from "../src";
import { applicationEmailTask } from "../src/prompts/application-email";
import { jobMatchTask } from "../src/prompts/job-match";
import { emailOptions, runEmailEval } from "./email";
import { evalEnv, REPORTS_DIR } from "./run";

it("evaluates synthetic application emails with Groq", async () => {
  const { runs, delayMs } = emailOptions(process.env);
  const config = parseAiConfig({ ...evalEnv(), AI_ENABLED: "true", AI_PROVIDER: "groq", GEMINI_ENABLED: "false" });
  if (config.problem) throw new Error(config.problem);
  let calls = 0;
  async function call<I, O>(task: AiTask<I, O>, input: I): Promise<O> {
    if (calls++ && delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));
    return (await generateStructured({ task, input, models: createModels(config, task, input) })).data;
  }
  const { total, report } = await runEmailEval({
    runs, outDir: path.join(REPORTS_DIR, new Date().toISOString().replace(/[:.]/g, "-") + "-email"),
    extract: description => call(jobMatchTask, { description }),
    generate: async input => (await call(applicationEmailTask, input)).lines,
    log: line => console.log(line),
  });
  console.log("Report: " + report);
  expect(total).toBe(0);
});
