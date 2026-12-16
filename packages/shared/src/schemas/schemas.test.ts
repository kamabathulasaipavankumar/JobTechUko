import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { weakSampleResume } from "../fixtures/weak-sample-resume";
import { createEmptyResume } from "../resume-factory";
import { LoginSchema, SignUpSchema } from "./auth";
import { FeedbackSchema, feedbackPagePath } from "./feedback";
import { landingChoiceQuery, parseLandingChoice } from "./landing";
import { PersonalInfoSchema, ResumeSchema } from "./resume";
import { RenameResumeSchema, ResumeIdSchema } from "./resume-record";

describe("fixtures", () => {
  it("sample and weak sample resumes are valid", () => {
    expect(ResumeSchema.safeParse(sampleResume).success).toBe(true);
    expect(ResumeSchema.safeParse(weakSampleResume).success).toBe(true);
  });
});

describe("createEmptyResume", () => {
  it("returns a valid resume with defaults", () => {
    const r = createEmptyResume({ fullName: "Ananya", email: "a@b.com" });
    expect(ResumeSchema.safeParse(r).success).toBe(true);
    expect(ResumeSchema.safeParse(JSON.parse(JSON.stringify(r))).success).toBe(true);
    expect(r.education).toEqual([]);
    expect(r.meta.templateId).toBe("first-step");
    expect(r.meta.sectionOrder.slice(0, 2)).toEqual(["summary", "education"]);
    expect(r.meta.sectionOrder).toHaveLength(10);
  });
  it("rejects a blank name or bad email", () => {
    expect(() => createEmptyResume({ fullName: "", email: "x" })).toThrow();
  });
  it("schemaVersion is enforced (server-side guard)", () => {
    const r = createEmptyResume({ fullName: "A", email: "a@b.com" });
    expect(ResumeSchema.safeParse({ ...r, schemaVersion: 1 }).success).toBe(false);
    expect(ResumeSchema.safeParse({ ...r, schemaVersion: 3 }).success).toBe(false);
  });
});

describe("PersonalInfoSchema", () => {
  const base = { fullName: "Ananya", email: "a@b.com", links: [] };
  it("phone must be E.164 when present", () => {
    expect(PersonalInfoSchema.safeParse({ ...base, phone: "+919876543210" }).success).toBe(true);
    expect(PersonalInfoSchema.safeParse({ ...base, phone: "" }).success).toBe(false);
    expect(PersonalInfoSchema.safeParse({ ...base, phone: "98765 43210" }).success).toBe(false);
  });
  it("caps links at 6", () => {
    const links = Array.from({ length: 7 }, () => ({ label: "x", url: "https://x.y" }));
    expect(PersonalInfoSchema.safeParse({ ...base, links }).success).toBe(false);
  });
});

describe("auth schemas", () => {
  it("normalizes email and enforces password length", () => {
    const r = SignUpSchema.safeParse({ fullName: " Ana ", email: "  A@B.com ", password: "12345678", consent: true });
    expect(r.success && r.data.email).toBe("a@b.com");
    expect(SignUpSchema.safeParse({ fullName: "A", email: "a@b.com", password: "short", consent: true }).success).toBe(
      false,
    );
    expect(LoginSchema.safeParse({ email: "a@b.com", password: "" }).success).toBe(false);
  });

  it("sign-up requires the consent checkbox", () => {
    const base = { fullName: "Ana", email: "a@b.com", password: "12345678" };
    for (const consent of [false, undefined, "on"]) {
      const r = SignUpSchema.safeParse({ ...base, consent });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(r.error.issues[0]?.message).toBe("Please agree to the Privacy Policy and Terms to continue");
      }
    }
  });
});

describe("resume record schemas", () => {
  const id = "11111111-1111-4111-8111-111111111111";
  it("rename trims and bounds the title", () => {
    expect(RenameResumeSchema.safeParse({ id, title: "  SDE  " }).data?.title).toBe("SDE");
    expect(RenameResumeSchema.safeParse({ id, title: "   " }).success).toBe(false);
    expect(RenameResumeSchema.safeParse({ id, title: "x".repeat(201) }).success).toBe(false);
    expect(RenameResumeSchema.safeParse({ id, title: "x".repeat(200) }).success).toBe(true);
  });
  it("ids must be UUIDs", () => {
    expect(ResumeIdSchema.safeParse("not-a-uuid").success).toBe(false);
    expect(RenameResumeSchema.safeParse({ id: null, title: "a" }).success).toBe(false);
  });
});

describe("landing choice", () => {
  it("parses valid choices and drops junk", () => {
    expect(parseLandingChoice({ intent: "optimize", source: "upload" })).toEqual({ intent: "optimize", source: "upload" });
    expect(parseLandingChoice({ intent: "hack", source: "x" })).toBeNull();
    expect(parseLandingChoice({ intent: "optimize", source: "x" })).toEqual({ intent: "optimize", source: undefined });
  });
  it("ignores source for 'build' and accepts URLSearchParams-like input", () => {
    // URLSearchParams-like (shared has no DOM lib): anything with get().
    const params = new Map([["intent", "build"], ["source", "paste"]]);
    expect(parseLandingChoice({ get: (k: string) => params.get(k) ?? null })).toEqual({
      intent: "build",
      source: undefined,
    });
    expect(parseLandingChoice({ intent: ["edit", "build"] })).toEqual({ intent: "edit", source: undefined });
  });
  it("builds a query string", () => {
    expect(landingChoiceQuery({ intent: "optimize", source: "paste" })).toBe("intent=optimize&source=paste");
    expect(landingChoiceQuery({ intent: "build" })).toBe("intent=build");
    expect(landingChoiceQuery(null)).toBe("");
  });
});

describe("meta.templateId", () => {
  it("accepts the three templates and defaults to classic", () => {
    for (const id of ["classic", "modern", "compact"]) {
      expect(ResumeSchema.parse({ ...sampleResume, meta: { templateId: id } }).meta.templateId).toBe(id);
    }
    expect(ResumeSchema.parse({ ...sampleResume, meta: {} }).meta.templateId).toBe("classic");
  });
  it("rejects unknown template ids", () => {
    expect(ResumeSchema.safeParse({ ...sampleResume, meta: { templateId: "fancy" } }).success).toBe(false);
  });
});

describe("FeedbackSchema", () => {
  it("trims the message and enforces 5-2000 characters", () => {
    expect(FeedbackSchema.parse({ message: "  The preview froze.  " }).message).toBe("The preview froze.");
    expect(FeedbackSchema.safeParse({ message: " abc " }).success).toBe(false);
    expect(FeedbackSchema.safeParse({ message: "x".repeat(2001) }).success).toBe(false);
  });

  it("only accepts a path, never a full URL", () => {
    expect(FeedbackSchema.safeParse({ message: "Broken here", pagePath: "/resume/1?view=edit" }).success).toBe(true);
    expect(FeedbackSchema.safeParse({ message: "Broken here", pagePath: "https://evil.example/" }).success).toBe(false);
  });

  it("feedbackPagePath keeps path + query, drops the query when too long", () => {
    expect(feedbackPagePath("/resume/1", "?view=edit")).toBe("/resume/1?view=edit");
    expect(feedbackPagePath("/resume/1", `?q=${"x".repeat(400)}`)).toBe("/resume/1");
    expect(feedbackPagePath(`/${"a".repeat(400)}`)).toHaveLength(300);
  });
});
