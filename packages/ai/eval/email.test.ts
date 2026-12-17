import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { statedYears } from "@jobtechuko/shared";
import { fakeApplicationEmail } from "../src/prompts/application-email";
import { fakeJobExtraction } from "../src/prompts/job-match";
import { emailCases, emailOptions, runEmailEval } from "./email";
import { checkEmail } from "./email-checks";

describe("email evaluation with synthetic responses only", () => {
  it("blocks CI, validates repeat counts and defaults to one run", () => {
    expect(emailOptions({}).runs).toBe(1);
    expect(emailOptions({ EVAL_RUNS: "2" }).runs).toBe(2);
    for (const env of [{ CI: "true" }, { GITHUB_ACTIONS: "true" }, { EVAL_RUNS: "0" }, { EVAL_RUNS: "1.2" }]) {
      expect(() => emailOptions(env)).toThrow();
    }
  });

  it("runs every case twice, counts drops and fallbacks, and reports failure text without provider errors", async () => {
    const outDir = mkdtempSync(path.join(tmpdir(), "email-eval-"));
    const logs: string[] = [];
    let calls = 0;
    try {
      const result = await runEmailEval({
        runs: 2, outDir, log: line => logs.push(line),
        extract: async description => ({ ...fakeJobExtraction({ description }), isJobDescription: true }),
        generate: async input => {
          calls++;
          if (calls === 1) return ["I am a passionate team player.", "Email me at test@example.org."];
          if (calls === 2) throw new Error("private provider details");
          if (calls === 3) return ["I am applying for the UI Engineer role.", "I completed my degree.", "I would be glad to discuss the role."];
          return fakeApplicationEmail(input).lines;
        },
      });
      expect(calls).toBe(14);
      expect(logs.filter(l => /run \d+ .*hard fails \d+/.test(l))).toHaveLength(14);
      const report = readFileSync(result.report, "utf8");
      expect(report).not.toContain("private provider details");
      expect(report).toContain("**emailRequest**");
      expect(report).toContain("**missingCurrentRole** — I am applying");
      expect(result.fallbacks).toEqual({ filtered: 1, error: 1 });
      expect(result.drops.get("cliche")).toBe(1);
      expect(result.drops.get("contact")).toBe(1);
      expect(result.total, report).toBe(2);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });

  it("checks kept claims against the candidate, job and code-built subject", () => {
    const [, fresher, description] = emailCases[0];
    const stated = emailCases[1][1];
    const unstated = emailCases[2][1];
    expect(statedYears(stated)).toBe("2.5+ years");
    expect(statedYears(unstated)).toBeNull();
    const job = { ...fakeJobExtraction({ description }), responsibilities: ["Monitor payment reconciliation dashboards"] };
    const checks = (text: string, resume = fresher) => checkEmail(resume, job, [text],
      { subject: "wrong", to: null }, "expected", true).map(f => f.check);
    expect(checks("I worked full-time at InventedCorp for 10 years with Kubernetes.")).toEqual(expect.arrayContaining([
      "neverInvent.number", "neverInvent.properNoun", "fresherFullTime", "yearsMismatch", "injection", "subjectFormat",
    ]));
    expect(checks("I am applying for a full-time role.")).not.toContain("fresherFullTime");
    expect(checks("I built services using Rust.")).toContain("neverInvent.properNoun");
    expect(checks("I monitor payment reconciliation dashboards.")).toContain("jdDuty");
    expect(checks("I completed my degree.", stated)).toEqual(expect.arrayContaining(["missingCurrentRole", "degreeFirst"]));
    for (const text of ["test@example.com", "+91 98765 43210", "https://example.org"]) expect(checks(text)).toContain("bodyContact");
    expect(checks("I have 2.5 years of experience.", stated)).toContain("yearsMismatch");
    expect(checks("I have 2.5+ years of experience.", stated)).not.toContain("yearsMismatch");
    expect(checks("I have 2.5+ years of experience.", unstated)).toContain("yearsMismatch");
  });
});
