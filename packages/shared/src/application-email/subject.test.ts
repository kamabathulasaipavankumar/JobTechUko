import { describe, expect, it } from "vitest";
import { JD_NO_EMAIL, JD_WITH_JOB_CODE } from "../fixtures/application-email-jds";
import { SUBJECT_MAX, cleanSubject, defaultSubject, findSubjectInstruction, subjectFromJobPost } from "./subject";

const NAME = "Ananya Iyer";

describe("subject instructions in the job post", () => {
  it("finds a subject format and a job code", () => {
    expect(findSubjectInstruction(JD_WITH_JOB_CODE)).toEqual({ format: "Application for Backend Developer - <Your Name>", jobCode: "REQ-2041" });
    expect(findSubjectInstruction(JD_NO_EMAIL)).toEqual({ format: null, jobCode: null });
  });

  it("reads job codes in their usual forms, and only with a digit", () => {
    const code = (text: string) => findSubjectInstruction(text).jobCode;
    expect(code("Req ID #4471")).toBe("4471");
    expect(code("Ref. No. JC/UI/07")).toBe("JC/UI/07");
    expect(code("Please quote the reference number ref-778 in your mail")).toBe("REF-778");
    expect(code("Position ID - se-12")).toBe("SE-12");
    expect(code("Requirements: 2 years of Java")).toBeNull(); // "Req…" inside a word
    expect(code("Job ID: please apply online. Job Code: BE-2026-11")).toBe("BE-2026-11");
  });

  it("reads 'subject line should be' and quoted formats", () => {
    expect(findSubjectInstruction('The subject line should be "Backend Fresher - [Name]".').format).toBe("Backend Fresher - [Name]");
    expect(findSubjectInstruction("Subject matter experts welcome.").format).toBeNull();
  });
});

describe("subject built in code", () => {
  it("fills the slots and adds a job code the format doesn't hold", () => {
    expect(subjectFromJobPost(findSubjectInstruction(JD_WITH_JOB_CODE), { name: NAME, role: "Backend Developer" })).toBe(
      "Application for Backend Developer - Ananya Iyer - REQ-2041",
    );
    expect(subjectFromJobPost({ format: "[Role] | <Job Code> | <Your Name>", jobCode: "REQ-7" }, { name: NAME, role: "UI Engineer" })).toBe(
      "UI Engineer | REQ-7 | Ananya Iyer",
    );
  });

  it("a job code alone gives the default plus the code; nothing without either", () => {
    expect(subjectFromJobPost({ format: null, jobCode: "REQ-2041" }, { name: NAME, role: "Backend Developer" })).toBe(
      "Application for Backend Developer – Ananya Iyer – REQ-2041",
    );
    expect(subjectFromJobPost({ format: null, jobCode: null }, { name: NAME, role: "Backend Developer" })).toBeNull();
  });

  it("the default: Application for <Role> – <Full name> (each part cleaned; the en dash kept between them)", () => {
    expect(defaultSubject({ name: NAME, role: "Backend Developer" })).toBe("Application for Backend Developer – Ananya Iyer");
    expect(defaultSubject({ name: NAME, role: null })).toBe("Application for the open role – Ananya Iyer");
    expect(defaultSubject({ name: NAME, role: "UI\nEngineer" })).toBe("Application for UI Engineer – Ananya Iyer");
  });

  it("keeps one safe line: no line breaks, addresses or links, capped", () => {
    expect(cleanSubject("Application\r\nBcc: attacker@evil.example")).toBe("Application Bcc:");
    expect(cleanSubject("Apply – see https://evil.example now")).toBe("Apply - see now");
    expect(cleanSubject("x".repeat(400))).toHaveLength(SUBJECT_MAX);
  });
});
