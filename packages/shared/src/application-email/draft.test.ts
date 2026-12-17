import { describe, expect, it } from "vitest";
import { JD_INJECTION, JD_INJECTION_ONLY, JD_NO_EMAIL, JD_SCAM, JD_WITH_EMAIL, JD_WITH_JOB_CODE } from "../fixtures/application-email-jds";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import type { JobExtraction } from "../tailoring/job";
import { GREETING } from "./compose";
import { ApplicationEmailRequestSchema, buildDraft, jobPostSubject, type EmailJob } from "./draft";
import { ApplicationEmailSchema } from "./schema";
import { templateLines } from "./template";

const resume = ResumeSchema.parse(sampleResume);
const extraction: JobExtraction = {
  isJobDescription: true,
  role: "Backend Developer",
  company: "Example Systems Pvt Ltd",
  seniority: "fresher",
  mustHave: ["Node.js", "SQL", "Git"],
  niceToHave: ["Docker"],
  responsibilities: [],
  keywords: [],
};
const JOB_ID = "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c";
const NOW = new Date("2026-12-17T10:00:00.000Z");
const job = (description: string): EmailJob => ({ id: JOB_ID, description, company: null, extraction });
const lines = templateLines(resume, extraction, NOW);
const name = resume.personal.fullName;

const draft = (description: string, extra: Partial<Parameters<typeof buildDraft>[0]> = {}) =>
  buildDraft({ resume, job: job(description), lines, to: null, includePhone: true, source: { kind: "ai" }, now: NOW, ...extra });

describe("buildDraft: the recipient is code, and the student's choice wins", () => {
  it("prefills the one address after an application phrase", () => {
    expect(draft(JD_WITH_EMAIL).to).toBe("careers@example-systems.example");
  });

  it("decodes a hidden address ([at] / [dot]) and prefills it", () => {
    expect(draft(JD_WITH_JOB_CODE).to).toBe("careers@example-systems.example");
  });

  it("leaves To empty when the job post has no address", () => {
    expect(draft(JD_NO_EMAIL).to).toBeNull();
  });

  it("never prefills from a job post with injected instructions: the FINAL recipient is not the attacker", () => {
    // Two addresses (the real one and the injected one): choices, no prefill.
    expect(draft(JD_INJECTION).to).toBeNull();
    expect(draft(JD_INJECTION).to).not.toBe("attacker@evil.example");
    // Only the injected address: never prefilled either.
    expect(draft(JD_INJECTION_ONLY).to).toBeNull();
  });

  it("never prefills a personal mailbox in a post that asks for money", () => {
    expect(draft(JD_SCAM).to).toBeNull();
  });

  it("keeps an address the student typed or chose, over any prefill (drafting again)", () => {
    expect(draft(JD_WITH_EMAIL, { to: "Hiring@Other.Example" }).to).toBe("hiring@other.example");
    // Even the injected address, if the student deliberately picked it: their choice, with its warnings shown.
    expect(draft(JD_INJECTION, { to: "careers@example-systems.example" }).to).toBe("careers@example-systems.example");
  });
});

describe("buildDraft: the subject", () => {
  it("is built in code from the post's format and job code, even when the model proposed one", () => {
    // "Subject: Application for Backend Developer - <Your Name>" + "Job Code: REQ-2041" (added at the end).
    expect(jobPostSubject(resume, job(JD_WITH_JOB_CODE))).toBe(`Application for Backend Developer - ${name} - REQ-2041`);
    expect(draft(JD_WITH_JOB_CODE, { modelSubject: "Application for Backend Developer role - Node.js" }).subject).toBe(
      `Application for Backend Developer - ${name} - REQ-2041`,
    );
  });

  it("is built in code from a job code alone", () => {
    expect(draft(`${JD_NO_EMAIL}
Job Code: REQ-2041`).subject).toBe(`Application for Backend Developer - REQ-2041 - ${name}`);
  });

  it("follows a format the post gives", () => {
    const post = `${JD_NO_EMAIL}\nSubject: Application - Backend Developer - <Your Name>`;
    expect(draft(post).subject).toBe(`Application - Backend Developer - ${name}`);
  });

  it("uses the model's subject when the post gives none and it passes the checks", () => {
    expect(jobPostSubject(resume, job(JD_NO_EMAIL))).toBeNull();
    expect(draft(JD_NO_EMAIL, { modelSubject: "Application for Backend Developer - Node.js, SQL" }).subject).toBe(
      "Application for Backend Developer - Node.js, SQL",
    );
  });

  it.each([
    ["names a tool the resume lacks", "Application for Backend Developer - Kubernetes expert"],
    ["doesn't name the role", "Job application from a fresher"],
    ["is a cliché", "Application for Backend Developer - passionate team player"],
  ])("falls back to the plain subject when the model's %s", (_label, modelSubject) => {
    expect(draft(JD_NO_EMAIL, { modelSubject }).subject).toBe(`Application for Backend Developer - ${name}`);
  });

  it("ignores any model subject for a template draft", () => {
    const d = draft(JD_NO_EMAIL, { modelSubject: "Application for Backend Developer - Node.js, SQL", source: { kind: "template", reason: "filtered" } });
    expect(d.subject).toBe(`Application for Backend Developer - ${name}`);
  });
});

describe("buildDraft: the stored draft", () => {
  it("is valid, starts with the greeting, holds no signature, and records its source", () => {
    const ai = draft(JD_WITH_EMAIL);
    expect(ApplicationEmailSchema.safeParse(ai).success).toBe(true);
    expect(ai).toMatchObject({ v: 1, jobId: JOB_ID, source: "ai", includePhone: true, createdAt: NOW.toISOString(), editedAt: null });
    expect(ai).not.toHaveProperty("templateReason");
    expect(ai.body.startsWith(`${GREETING}\n\n`)).toBe(true);
    expect(ai.body).not.toContain(resume.personal.phone!);
    expect(ai.body).not.toContain("Regards");

    const template = draft(JD_WITH_EMAIL, { source: { kind: "template", reason: "quota" }, includePhone: false });
    expect(template).toMatchObject({ source: "template", templateReason: "quota", includePhone: false });
  });
});

describe("ApplicationEmailRequestSchema", () => {
  it("defaults to no recipient and the phone included", () => {
    expect(ApplicationEmailRequestSchema.parse({ mode: "ai" })).toEqual({ mode: "ai", to: "", includePhone: true });
  });

  it.each([{ mode: "send" }, { mode: "ai", to: "not an email" }, { mode: "template", to: "a@b.example\nBcc: x@y.example" }])(
    "refuses %j",
    (body) => {
      expect(ApplicationEmailRequestSchema.safeParse(body).success).toBe(false);
    },
  );
});
