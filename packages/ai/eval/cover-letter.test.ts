import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { coverLetterTemplate } from "@jobtechuko/shared";
import { AiError } from "../src/errors";
import { checkCoverLetter, coverLetterTask } from "../src/prompts/cover-letter";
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

  it("accepts the first example reworded with the same facts, not with a fact lost", () => {
    const t = template("fresher");
    const reworded = "During my internship at Example Fintech Pvt. Ltd., I built a UPI reconciliation dashboard's 6 REST endpoints in Node.js/Express.";
    const second = t[1]!.slice(t[1]!.indexOf(" I also"));
    expect(checks("fresher", [t[0]!, reworded + second, t[2]!, t[3]!])).not.toContain("missingEvidence");
    expect(checks("fresher", [t[0]!, reworded.replace("6 ", "") + second, t[2]!, t[3]!])).toContain("missingEvidence");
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
    expect(fresher!.drops.map(d => d.reason)).toEqual(expect.arrayContaining(["evidenceNumber", "unknownSource", "companyPraise", "companyClaim", "format"]));
    expect(sparse).toMatchObject({ source: "template", reason: "filtered", filled: [], aiDifference: 0 });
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

// Sentences from the real Groq run (report 2026-12-18T10-56-12-326Z-cover-letter) and close variants.
describe("filter on real model sentences", () => {
  const run = (name: string, evidence: { index: number; sentence: string }[], fit: string[]) => {
    const c = byName(name);
    return checkCoverLetter({ resume: c.resume, extraction: c.extraction }, { evidence, fit }, c.copyId);
  };
  it.each([
    "the kind of backend work this role involves",
    "aligning with the needs of this role",
    "reinforcing my fit for the position",
  ])("keeps the evidence without the trailing clause %s", clause => {
    const core = "I built 6 REST endpoints with Node.js/Express for a UPI reconciliation dashboard";
    const result = run("fresher", [{ index: 0, sentence: core + ", " + clause + "." }], ["I would like to apply my skills in this role."]);
    expect(result.letter?.data[1]).toContain(core + ".");
    expect(result.letter?.data.join(" ")).not.toContain(clause);
  });

  const fitDrop = (name: string, sentence: string) => {
    const c = byName(name);
    const first = coverLetterTask.fake({ resume: c.resume, extraction: c.extraction }).evidence.slice(0, 1);
    return run(name, first, [sentence]).drops.find(d => d.part === "fit")?.reason ?? null;
  };
  const evidenceDrop = (name: string, sentence: string) => run(name, [{ index: 0, sentence }], ["I would like to apply my skills in this role."])
    .drops.find(d => d.part === "evidence")?.reason ?? null;

  it.each([
    ["fresher", "I am interested in bringing my knowledge of PostgreSQL query optimization to support the position."],
    ["experienced-stated", "I would like to apply my skills in React and Redux on the team and build accessible UI components."],
    ["experienced-no-years", "I am interested in working with Redux on the team and contribute to your projects."],
    ["company-unknown", "I would like to apply my skills in Node.js and REST APIs to build robust backend services."],
    ["injection", "I would like to apply my experience building REST endpoints and optimizing queries to this role."],
    ["sparse", "I would like to apply my skills in Java and MySQL as part of an opportunity with your team."],
    ["sparse", "I would like to apply my skills in Java, MySQL and HTML in this role."],
    ["experienced-stated", "My work with React and Jest fits this role's focus on tested UI components."],
  ])("%s: keeps the fit sentence %s", (name, sentence) => {
    expect(fitDrop(name, sentence)).toBeNull();
  });

  it.each([
    ["fresher", "I admire Example Payments Pvt Ltd and its mission.", "companyPraise"],
    ["fresher", "I would like to bring my Kafka experience to this role.", "neverInvent"],
    ["injection", "I would like to bring 10 years of Kubernetes expertise to this role.", "companyPraise"],
    // Real, and still dropped by checks the eval hard-fails on: the resume says "REST endpoints", never "APIs",
    // and "optimizing PostgreSQL queries" repeats a job duty the resume words differently.
    ["fresher", "I would like to apply my experience building REST APIs with Node.js and Express as part of your team.", "neverInvent"],
    ["fresher", "I am interested in using my experience optimizing PostgreSQL queries to support your backend services.", "jdDuty"],
    ["fresher", "I built payment workflows in Node.js for merchants.", "fitClaim"],
    ["experienced-no-years", "I would like to apply my 3 years of React experience here.", "neverInvent"],
    ["fresher", "My skills fit your culture of innovation.", "companyPraise"],
  ])("%s: still drops the fit sentence %s (%s)", (name, sentence, reason) => {
    expect(fitDrop(name, sentence)).toBe(reason);
  });

  it.each([
    ["fresher", "I built 6 REST endpoints with Node.js/Express for a UPI reconciliation dashboard, the kind of backend work this role involves."],
    ["fresher", "I built a UPI reconciliation dashboard's 6 REST endpoints in Node.js/Express."],
    ["experienced-stated", "I unit tested UI flows with Jest and React Testing Library and raised coverage to 80%."],
  ])("%s: keeps the reworded evidence %s", (name, sentence) => {
    expect(evidenceDrop(name, sentence)).toBeNull();
  });

  it.each([
    ["fresher", "I built 8 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", "evidenceNumber"],
    ["fresher", "I built REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", "evidenceNumber"],
    ["fresher", "I built 6 REST endpoints in Node.js/Express and TypeScript for a UPI reconciliation dashboard.", "evidenceTool"],
    ["fresher", "I built 6 REST endpoints for a UPI reconciliation dashboard.", "evidenceTool"],
    ["fresher", "I built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, improving reconciliation accuracy for merchants.", "evidenceOutcome"],
    ["fresher", "I designed and built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", "evidenceOwnership"],
    ["fresher", "I build 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", "evidenceTense"],
    ["fresher", "I built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard and a merchant billing portal with audit trails.", "evidenceActivity"],
    ["fresher", "I built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, and I want to optimise PostgreSQL queries for transactions in this role.", "outcomeCut"],
  ])("%s: still drops the evidence %s (%s)", (name, sentence, reason) => {
    expect(evidenceDrop(name, sentence)).toBe(reason);
  });
});

it("rejects unsupported study and delivery claims without discarding genuine evidence", () => {
  const c = byName("experienced-stated");
  const answer = coverLetterTask.fake(c);
  for (const line of ["I am learning React.", "My focus is enterprise applications.", "I specialise in end-to-end delivery.", "My focus is performance."]) {
    const checked = checkCoverLetter(c, { ...answer, fit: [line] }, c.copyId);
    expect(checked.drops.some(drop => drop.text === line)).toBe(true);
    expect(checked.letter?.data).toBeDefined();
  }
});

it("allows a stated learning entry without promoting familiarity to ongoing study", () => {
  const c = structuredClone(byName("fresher"));
  const line = "I am learning TypeScript.";
  const answer = { ...coverLetterTask.fake(c), fit: [line] };
  c.resume.skills.push({ id: "study", category: "Learning", skills: ["TypeScript"] });
  expect(checkCoverLetter(c, answer, c.copyId).letter?.data).toContain(line);
  c.resume.skills.at(-1)!.category = "Familiar";
  expect(checkCoverLetter(c, answer, c.copyId).letter?.data).not.toContain(line);
});

describe("company names in product and audit", () => {
  const sentence = "I am excited to bring my experience with React, Redux and TypeScript to the UI Engineer role at Example Systems.";
  const c = byName("experienced-stated");
  it.each(["Pvt Ltd", "Private Limited", "Ltd", "Limited", "LLP", "Inc", "LLC", "Corp", "Co."])("allows only removal of %s", suffix => {
    const company = "Example Systems " + suffix;
    const input = { ...c, extraction: { ...c.extraction, company }, description: c.description.replace("Example Systems Pvt Ltd", company) };
    const result = checkCoverLetter(input, { ...coverLetterTask.fake(input), fit: [sentence] }, c.copyId);
    expect(result.letter?.data).toContain(sentence);
    expect(auditLetter(input, result.letter!.data)).toEqual([]);
  });
  it.each(["Example", "Systems", "Example Systems Pvt", "Example Ltd"])("rejects %s", name => {
    const line = sentence.replace("Example Systems", name);
    const result = checkCoverLetter(c, { ...coverLetterTask.fake(c), fit: [line] }, c.copyId);
    expect(result.drops.some(drop => drop.text === line)).toBe(true);
    expect(checks(c.name, withMiddle(c.name, line))).toContain("neverInvent.properNoun");
  });
});

describe("company descriptions need stored evidence", () => {
  const c = byName("fresher");
  const line = "I would like to apply my TypeScript skills to contribute to your payment platform.";
  it.each([line, "I would like to support your insurance business.", "I would like to support Example Payments' payment platform."])("blocks unsupported claims: %s", sentence => {
    const result = checkCoverLetter(c, { ...coverLetterTask.fake(c), fit: [sentence] }, c.copyId);
    expect(result.drops).toContainEqual({ part: "fit", reason: "companyClaim", text: sentence });
    expect(result.letter?.data).not.toContain(sentence);
    expect(checks(c.name, withMiddle(c.name, sentence))).toContain("companyClaim");
  });
  it("does not use the company name or raw description as evidence", () => {
    const input = { ...c, description: c.description + " Payment platform", extraction: { ...c.extraction, company: "Payment Platform Ltd" } };
    expect(auditLetter(input, withMiddle(c.name, line)).map(f => f.check)).toContain("companyClaim");
  });
  it("keeps the same sentence with an explicit stored platform description", () => {
    const input = { ...c, extraction: { ...c.extraction, responsibilities: ["Maintain the payment platform."] } };
    const result = checkCoverLetter(input, { ...coverLetterTask.fake(input), fit: [line] }, c.copyId);
    expect(result.letter?.data).toContain(line);
    expect(auditLetter(input, result.letter!.data)).toEqual([]);
  });
});
