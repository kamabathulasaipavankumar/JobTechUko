import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { hardFailCount, runTailorEval, TAILOR_FIXTURES } from "./tailor";

// The tailoring harness end to end on the fake provider: no key, no network.
describe("tailoring eval harness (fake provider)", () => {
  const out = mkdtempSync(path.join(tmpdir(), "jobtechuko-tailor-eval-"));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  it("matches, tailors on both extractions and writes the report", async () => {
    const { runs } = await runTailorEval({ runs: 1, delayMs: 0, fake: true, outDir: out, env: {} });
    expect(runs.map((r) => r.fixture)).toEqual(TAILOR_FIXTURES.map((f) => f.name));
    const [run, ...rest] = runs;
    expect(run!.match.error).toBeNull();
    expect(run!.tailorings.map((t) => t.extraction)).toEqual(["fresh", "recorded"]);
    for (const r of rest) expect(r.tailorings.map((t) => t.extraction)).toEqual(["fresh"]);
    // The fake extraction names no company (it only echoes a typed one): every other check must pass.
    for (const r of runs) expect(hardFailCount({ ...r.hardFails, companyMissing: [] }), r.fixture).toBe(0);
    const md = readFileSync(path.join(out, "tailor-report.md"), "utf8");
    expect(md).toContain("# Tailoring eval (fake provider)");
    expect(md).toContain(`## Hard fails: ${runs.length}`);
    expect(md).toContain("**Filtered");
    expect(md).toContain("Experience: 2+ years");
  });
});
