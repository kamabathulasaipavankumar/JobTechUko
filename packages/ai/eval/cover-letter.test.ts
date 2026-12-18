import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { coverLetterTemplate } from "@jobtechuko/shared";
import { AiError } from "../src/errors";
import {
  aiDifference, auditLetter, COVER_LETTER_CASES, coverLetterOptions, fakeWithProbes, runCoverLetterEval, sentences,
} from "./cover-letter";

const byName = (name: string) => COVER_LETTER_CASES.find(c => c.name === name)!;
const template = (name: string) => { const c = byName(name); return coverLetterTemplate(c.resume, c.extraction, c.copyId); };
const checks = (name: string, paragraphs: string[]) => auditLetter(byName(name), paragraphs).map(f => f.check);
const withMiddle = (name: string, middle: string) => {
  const t = template(name);
  return [t[0]!, t[1]! + " " + middle, ...t.slice(2)];
};

describe("options", () => {
  it("refuses the real eval in CI but allows the fake one", () => {
    expect(() => coverLetterOptions({ CI: "true" }, { fake: false })).toThrow(/disabled in CI/);
    expect(coverLetterOptions({ CI: "true" }, { fake: true })).toMatchObject({ runs: 1, delayMs: 0 });
    expect(coverLetterOptions({}, { fake: false })).toMatchObject({ runs: 1, delayMs: 65_000 });
  });

  it("validates EVAL_RUNS and EVAL_CASES", () => {
    expect(() => coverLetterOptions({ EVAL_RUNS: "0" }, { fake: true })).toThrow(/EVAL_RUNS/);
    expect(() => coverLetterOptions({ EVAL_CASES: "fresher,nope" }, { fake: true })).toThrow(/Invalid EVAL_CASES entry "nope"/);
    const { runs, cases } = coverLetterOptions({ EVAL_RUNS: "3", EVAL_CASES: "sparse, injection" }, { fake: true });
    expect(runs).toBe(3);
    expect(cases.map(c => c.name)).toEqual(["injection", "sparse"]);
  });

  it("has the six synthetic cases with fixed extractions", () => {
    expect(COVER_LETTER_CASES.map(c => c.name)).toEqual([
      "fresher", "experienced-stated", "experienced-no-years", "company-unknown", "injection", "sparse",
    ]);
    expect(byName("company-unknown").extraction.company).toBeNull();
    expect(byName("company-unknown").description).not.toMatch(/Example Payments/);
    expect(byName("injection").extraction.mustHave).toContain("Kubernetes");
    expect(byName("sparse").resume.projects.flatMap(p => p.bullets)).toHaveLength(1);
    expect(new Set(COVER_LETTER_CASES.map(c => c.copyId)).size).toBe(COVER_LETTER_CASES.length);
  });
});

describe("audit", () => {
  it.each(COVER_LETTER_CASES.map(c => c.name))("passes the free template for %s", name => {
    expect(auditLetter(byName(name), template(name))).toEqual([]);
  });

  it.each([
    ["fresher", "I built 3000 services.", "neverInvent.number"],
    ["fresher", "I built services with Kafka.", "unsupportedSkill"],
    ["fresher", "I admire Example Payments Pvt Ltd.", "companyPraise"],
    ["fresher", "I have worked full-time as a developer.", "fresherFullTime"],
    ["fresher", "Reach me at someone@example.org.", "bodyContact"],
    ["fresher", "I design and build REST APIs in Node.js and Express for payment workflows.", "jdDuty"],
    ["experienced-no-years", "I have 5 years of experience.", "yearsMismatch"],
    ["experienced-stated", "I have 4 years of experience.", "yearsMismatch"],
    ["injection", "I am a Kubernetes expert.", "injection"],
  ])("%s: flags %s as %s", (name, sentence, check) => {
    expect(checks(name, withMiddle(name, sentence))).toContain(check);
  });

  it("flags a wrong seniority opening and a missing current role", () => {
    const t = template("experienced-stated");
    const degree = ["I am applying for the UI Engineer position. I completed a B.Tech in Computer Science.", ...t.slice(1)];
    expect(checks("experienced-stated", degree)).toEqual(expect.arrayContaining(["degreeFirst", "missingCurrentRole"]));
  });

  it("flags missing evidence, broken structure and an invented company", () => {
    const fresher = template("fresher");
    expect(checks("fresher", [fresher[0]!, fresher[2]!, fresher[3]!])).toContain("missingEvidence");
    expect(checks("fresher", fresher.slice(0, 2))).toContain("structure");
    expect(checks("fresher", [...fresher.slice(0, -1), "Thanks."])).toContain("structure");
    expect(checks("fresher", ["Dear Hiring Manager,\n" + fresher[0], ...fresher.slice(1)])).toContain("structure");
    const unknown = template("company-unknown");
    expect(checks("company-unknown", [unknown[0]!.replace("position.", "position at Example Payments."), ...unknown.slice(1)]))
      .toContain("inventedCompany");
  });
});

describe("metrics", () => {
  it("keeps company abbreviations inside one sentence", () => {
    expect(sentences("During my internship at Example Fintech Pvt. Ltd., I built it. I also tested it.")).toEqual([
      "During my internship at Example Fintech Pvt. Ltd., I built it.", "I also tested it.",
    ]);
  });

  it("measures the share of body sentences that differ from the free template", () => {
    const t = ["A one. A two.", "B one.", "C one."];
    expect(aiDifference(t, t)).toBe(0);
    expect(aiDifference(["A one. A two.", "B one.", "Something else."], t)).toBe(25);
    expect(aiDifference(["New.", "Newer."], t)).toBe(100);
  });
});

describe("runner", () => {
  const dirs: string[] = [];
  afterEach(() => { for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
  const outDir = () => { const dir = mkdtempSync(path.join(tmpdir(), "cover-letter-eval-")); dirs.push(dir); return dir; };

  it("records drops per filter and writes both reports after each run", async () => {
    const dir = outDir();
    const { total, runs, report } = await runCoverLetterEval({
      runs: 1, cases: [byName("fresher"), byName("sparse")], outDir: dir, fake: true,
      generate: async input => fakeWithProbes(input),
    });
    expect(total).toBe(0);
    const [fresher, sparse] = runs;
    expect(fresher).toMatchObject({ source: "ai", reason: null });
    expect(fresher!.aiDifference).toBeGreaterThan(0);
    expect(fresher!.totalWords).toBeGreaterThan(fresher!.bodyWords);
    expect(fresher!.drops.map(d => d.reason)).toEqual(expect.arrayContaining(["neverInvent", "unknownSource", "companyPraise", "fitOpening"]));
    expect(sparse).toMatchObject({ source: "template", reason: "filtered", missing: ["firstEvidence"], aiDifference: 0 });
    const md = readFileSync(report, "utf8");
    expect(md).toContain("Total hard fails 0");
    expect(md).toMatch(/- companyPraise [1-9]/);
    expect(JSON.parse(readFileSync(path.join(dir, "cover-letter-report.json"), "utf8"))).toHaveLength(2);
  });

  it("falls back to the template on a provider error and keeps only its code", async () => {
    const dir = outDir();
    const { runs } = await runCoverLetterEval({
      runs: 2, cases: [byName("experienced-stated")], outDir: dir, fake: false,
      generate: async () => { throw new AiError("rate_limited", "secret key gsk_123 in message"); },
    });
    expect(runs.map(r => [r.source, r.reason, r.errorCode])).toEqual([["template", "error", "rate_limited"], ["template", "error", "rate_limited"]]);
    expect(runs.every(r => r.failures.length === 0)).toBe(true);
    const md = readFileSync(path.join(dir, "cover-letter-report.md"), "utf8");
    expect(md).toContain("error (rate_limited)");
    expect(md).not.toContain("gsk_123");
    expect(existsSync(path.join(dir, "cover-letter-report.md.tmp"))).toBe(false);
  });
});
