import path from "node:path";
import { expect, it } from "vitest";
import { coverLetterOptions, fakeWithProbes, runCoverLetterEval } from "./cover-letter";
import { REPORTS_DIR } from "./run";

// CI-safe: the fake provider plus probe sentences, no credentials or network.
it("evaluates synthetic cover letters with the fake provider", async () => {
  const { runs, cases } = coverLetterOptions(process.env, { fake: true });
  const { total, report } = await runCoverLetterEval({
    runs, cases, fake: true,
    outDir: path.join(REPORTS_DIR, new Date().toISOString().replace(/[:.]/g, "-") + "-cover-letter-fake"),
    generate: async input => fakeWithProbes(input),
    log: line => console.log(line),
  });
  console.log("Report: " + report);
  expect(total).toBe(0);
});
