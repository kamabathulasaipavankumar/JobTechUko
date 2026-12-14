import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { rescore, runEval } from "./run";

// The harness end to end on the fake provider: no key, no network.
describe("eval harness (fake provider)", () => {
  const out = mkdtempSync(path.join(tmpdir(), "jobtechuko-eval-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("runs every fixture through the real filter and writes JSON, markdown and raw answers", async () => {
    const { report, dir } = await runEval({ runs: 1, delayMs: 0, fake: true, outDir: out, env: {} });
    expect(dir).toBe(out);
    expect(report.runs.map((r) => r.fixture)).toEqual(["sample-plus", "mechanical", "sparse", "strong"]);
    for (const r of report.runs) {
      expect(r.error).toBeNull();
      expect(r.kept).toBeLessThanOrEqual(r.returned);
    }
    expect(report.runs.find((r) => r.fixture === "sample-plus")!.kept).toBeGreaterThan(0);
    const md = readFileSync(path.join(out, "report.md"), "utf8");
    expect(md).toContain("# AI eval: prompt v11 (fake provider)");
    expect(md).toMatch(/\| \*\*keep rate\*\* \| .*%/);
    expect(md).toContain("| overLimit |");
    expect(JSON.parse(readFileSync(path.join(out, "raw", "strong-run1.json"), "utf8")).wire).toBeTruthy();
    // Re-scoring the saved answers gives the same result with an unchanged filter.
    expect(rescore(out).runs.map((r) => r.kept)).toEqual(report.runs.map((r) => r.kept));
  });
});
