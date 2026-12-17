import { ApplicationEmailSchema, JD_INJECTION, JD_SCAM, JD_WITH_EMAIL, type JobExtraction } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { emailContext } from "./context";

const extraction = { company: "Example Systems Pvt Ltd" } as JobExtraction;
const usage = { used: 1, limit: 5, credits: 0, nextReset: "2027-01-01" };
const draft = ApplicationEmailSchema.parse({
  v: 1,
  jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c",
  to: null,
  subject: "Application for Backend Developer",
  body: "Dear Hiring Manager,\\n\\nHello.",
  includePhone: true,
  source: "ai",
  createdAt: "2026-12-17T10:00:00.000Z",
  editedAt: null,
});
const build = (description: string | null, stored: unknown = null) =>
  emailContext({
    stored,
    updatedAt: "2026-12-17T09:00:00.000Z",
    job: description === null ? null : { description, company: null, extraction },
    ownEmail: "student@example.com",
    usage,
  });

describe("emailContext (what the Application drafts card gets; never the job post)", () => {
  it("prefills a safe address and lists what the job post holds", () => {
    const ctx = build(JD_WITH_EMAIL);
    expect(ctx.prefill).not.toBeNull();
    expect(ctx.candidates).toContain(ctx.prefill);
    expect(ctx).toMatchObject({ jobAvailable: true, company: "Example Systems Pvt Ltd", feeWarning: null, usage, draft: null });
    expect(JSON.stringify(ctx)).not.toContain(JD_WITH_EMAIL.slice(0, 40));
  });

  it("never prefills the injection post's address", () => {
    expect(build(JD_INJECTION).prefill).toBeNull();
  });

  it("passes the fee warning for a job post that asks for money", () => {
    expect(build(JD_SCAM).feeWarning).toMatch(/asks for money/);
  });

  it("keeps a valid stored draft, drops one that doesn't parse", () => {
    expect(build(JD_WITH_EMAIL, draft).draft).toEqual(draft);
    expect(build(JD_WITH_EMAIL, { v: 1 }).draft).toBeNull();
  });

  it("a deleted job: the draft stays, nothing from the job post", () => {
    expect(build(null, draft)).toMatchObject({ draft, jobAvailable: false, candidates: [], prefill: null, feeWarning: null });
  });
});
