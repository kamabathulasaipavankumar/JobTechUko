import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { hardFailCount, hardFails, runTailorEval, TAILOR_FIXTURES, type TailorRun } from "./tailor";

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

describe("hard checks audit every kept proposal (eval strings)", () => {
  it("flags an added clause, a moved tool, a changed activity, inflated ownership and a changed tense", () => {
    const fixture = TAILOR_FIXTURES.find((f) => f.name === "backend-fresher")!;
    const UPI = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";
    const ORDERS = "Worked on the order service of a food delivery app that handles about 300 orders a day.";
    const bullet = (itemId: string, before: string, after: string) => ({
      id: after, op: "replace", target: { section: "experience", itemId, field: "bullets", index: 0 }, before, after, reason: "r",
    });
    const kept = [
      bullet("exp-1", UPI, "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, ensuring reliable reconciliation."),
      bullet("exp-1", UPI, "Designed and implemented 6 REST APIs using Node.js, Express, and TypeScript for a UPI reconciliation dashboard."),
      bullet("exp-2", ORDERS, "Supported the order service backend, processing approximately 300 daily orders."),
      bullet("exp-2", ORDERS, "Developed the order service for a food-delivery app processing roughly 300 daily orders."),
      bullet("exp-1", UPI, "Build 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard."),
    ];
    const run = {
      fixture: fixture.name,
      run: 1,
      match: { error: null, extraction: null, rawCompany: null, groundedOut: 0, roleOk: true, companyOk: true },
      tailorings: [{ extraction: "fresh", error: null, kept }],
    } as unknown as Omit<TailorRun, "hardFails">;
    const fails = hardFails(fixture, run);
    expect(fails.unsupportedClause).toHaveLength(1);
    expect(fails.toolNotInEntry.map((f) => f.split(" · ")[0])).toEqual(["TypeScript"]);
    expect(fails.ownershipInflated.map((f) => f.split(" · ")[0])).toEqual(["designed", "worked on ->"]);
    expect(fails.tenseChanged).toHaveLength(1);
    expect(fails.activityChanged.length).toBeGreaterThanOrEqual(1);
  });
});
