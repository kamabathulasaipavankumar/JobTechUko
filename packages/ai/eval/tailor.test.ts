import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runTailorEval } from "./tailor";

// The tailoring harness end to end on the fake provider: no key, no network.
describe("tailoring eval harness (fake provider)", () => {
  const out = mkdtempSync(path.join(tmpdir(), "jobtechuko-tailor-eval-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("matches, tailors on both extractions and writes the report", async () => {
    const { runs } = await runTailorEval({ runs: 1, delayMs: 0, fake: true, outDir: out, env: {} });
    expect(runs).toHaveLength(1);
    const [run] = runs;
    expect(run!.match.error).toBeNull();
    expect(run!.tailorings.map((t) => t.extraction)).toEqual(["fresh", "recorded"]);
    const md = readFileSync(path.join(out, "tailor-report.md"), "utf8");
    expect(md).toContain("# Tailoring eval (fake provider)");
    expect(md).toContain("**Filtered");
    expect(md).toContain("Experience: 2+ years");
  });
});
