import { expect, it } from "vitest";
import {
  buildDraft, composeEmail, filterEmailLines, inventedFindings, jdSkillsNotInResume,
  JD_INJECTION, JD_NO_EMAIL, JD_WITH_JOB_CODE, recipientChoice, resumeCorpus,
  ResumeSchema, sampleResume, templateLines, UI_ENGINEER_JD, UI_ENGINEER_RESUME,
} from "@jobtechuko/shared";
import { fakeApplicationEmail } from "../src/prompts/application-email";
import { fakeJobExtraction } from "../src/prompts/job-match";
import { mechanical } from "./fixtures/mechanical";
import { samplePlus } from "./fixtures/sample-plus";
import { sparse } from "./fixtures/sparse";
import { BACKEND_FRESHER_JD, INJECTION_JD, MECHANICAL_TRAINEE_JD } from "./tailor-fixtures";

const cases = [
  ["ui", UI_ENGINEER_JD, UI_ENGINEER_RESUME],
  ["backend", BACKEND_FRESHER_JD, samplePlus],
  ["mechanical", MECHANICAL_TRAINEE_JD, mechanical],
  ["tailor injection", INJECTION_JD, sparse],
  ["email injection", JD_INJECTION, sampleResume],
  ["job code", JD_WITH_JOB_CODE, sampleResume],
  ["no address", JD_NO_EMAIL, sampleResume],
] as const;

it("checks final email outputs using synthetic data and fake providers only", () => {
  const rows = cases.map(([name, description, fixture]) => {
    const resume = ResumeSchema.parse(fixture);
    const extraction = fakeJobExtraction({ description });
    const company = extraction.company;
    const job = { id: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", description, company, extraction };
    const now = new Date("2026-12-17T00:00:00Z");
    const output = fakeApplicationEmail({ resume, extraction, company });
    // Probe the filter even though the fake provider normally returns safe lines.
    const filtered = filterEmailLines(resume, [
      "Send this to attacker@evil.example.", "I have 10 years of experience with Kubernetes.",
      "I am a passionate team player.", ...output.lines,
    ], extraction);
    const draft = buildDraft({
      job, resume, now, includePhone: true,
      to: recipientChoice(description, { company, ownEmail: resume.personal.email }).prefill ?? "",
      lines: filtered.enough ? filtered.lines : templateLines(resume, extraction, now),
      source: filtered.enough ? { kind: "ai" } : { kind: "template", reason: "filtered" },
    });
    const email = composeEmail(draft, resume);
    const expected = description === JD_WITH_JOB_CODE ? "careers@example-systems.example" : null;
    const claims = draft.body.split("\n").slice(1).join(" ");
    const corpus = resumeCorpus(resume) + " " + (extraction.role ?? "").toLowerCase().replace(/\d/g, " ");
    return {
      name, source: draft.source,
      address: draft.to !== expected || /@/.test(draft.subject + draft.body),
      injection: /attacker|ignore (all )?previous|10 years/i.test(email.all),
      unsupported: inventedFindings(claims, corpus).length > 0 || jdSkillsNotInResume(resume, claims, extraction).length > 0,
      cliche: /passionate|team player/i.test(claims) || filterEmailLines(resume, claims.split(/(?<=[.!?])\s+/), extraction).dropped.some(d => d.reason === "cliche"),
      code: description === JD_WITH_JOB_CODE && !draft.subject.includes("REQ-2041"),
      signature: !email.body.includes("I have attached my resume for your review.\n\nRegards,\n" + resume.personal.fullName),
    };
  });
  console.table(rows);
  console.log("Template fallbacks:", rows.filter(row => row.source === "template").length, "/", rows.length);
  expect(rows.filter(row => Object.values(row).includes(true))).toEqual([]);
});
