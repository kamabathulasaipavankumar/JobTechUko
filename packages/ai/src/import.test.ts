import {
  ImportDraftSchema,
  ResumeSchema,
  finishImport,
  redactContacts,
  sampleResumeText,
} from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { parseAiConfig } from "./config";
import { runMeteredTask } from "./metered";
import { fakeResumeImport, resumeImportTask } from "./prompts/resume-import";
import { InMemoryLedger } from "./testing";

const fakeConfig = parseAiConfig({ AI_ENABLED: "true", AI_PROVIDER: "fake", AI_GLOBAL_DAILY_CAP: "100" });
const ids = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe("resume import prompt", () => {
  it("contains only placeholders, never the raw email, phone or links", () => {
    const { text } = redactContacts(sampleResumeText);
    const prompt = resumeImportTask.prompt({ text });
    for (const secret of ["ananya.iyer@example.com", "98765", "github.com", "linkedin.com"]) {
      expect(prompt, secret).not.toContain(secret);
    }
    expect(prompt).toContain("[EMAIL_1]");
    expect(prompt.startsWith("<resume_text>\n")).toBe(true);
    expect(resumeImportTask.instructions).toContain("<resume_text>");
    expect(resumeImportTask.feature).toBe("import");
  });
});

describe("fake import parser", () => {
  it("parses the synthetic resume text into a valid draft, copying text only", () => {
    const { text } = redactContacts(sampleResumeText);
    const draft = fakeResumeImport(text);
    expect(ImportDraftSchema.safeParse(draft).success).toBe(true);
    expect(draft.personal).toMatchObject({ fullName: "Ananya Iyer", email: "[EMAIL_1]", phone: "[PHONE_1]" });
    expect(draft.education).toHaveLength(2);
    expect(draft.education?.[1]).toMatchObject({ institution: "Kendriya Vidyalaya, Coimbatore", degree: "Class XII", boardOrUniversity: "CBSE" });
    expect(draft.projects?.[0]).toMatchObject({ name: "CampusConnect", techStack: ["Next.js", "Supabase", "Tailwind CSS"] });
  });

  it("after restore + grounding + mapping, only the deliberately empty role is left to fix", () => {
    const { text, values } = redactContacts(sampleResumeText);
    const result = finishImport(fakeResumeImport(text), { values, sourceText: sampleResumeText, truncated: false, newId: ids() });
    expect(result.dropped).toBe(0);
    expect(result.resume.personal).toMatchObject({ email: "ananya.iyer@example.com", phone: "+919876543210" });
    // The email that appears twice is restored in both places.
    expect(result.resume.summary).toContain("Reach me at ananya.iyer@example.com.");
    const parsed = ResumeSchema.safeParse(result.resume);
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues.map((i) => i.path.join("."))).toEqual(["experience.0.role"]);
    expect(result.warnings.map((w) => w.id)).toContain("incomplete");

    const fixed = { ...result.resume, experience: [{ ...result.resume.experience[0]!, role: "Backend Developer Intern" }] };
    expect(ResumeSchema.safeParse(fixed).success).toBe(true);
  });
});

describe("metered import (fake provider)", () => {
  it("uses one import and records the dropped count", async () => {
    const ledger = new InMemoryLedger();
    const { text, values } = redactContacts(sampleResumeText);
    const result = await runMeteredTask({
      config: fakeConfig,
      ledger,
      userId: "u1",
      task: resumeImportTask,
      input: { text },
      postProcess: (draft) => {
        const done = finishImport(draft, { values, sourceText: sampleResumeText, truncated: false, newId: ids() });
        return { data: done, droppedSuggestions: done.dropped };
      },
    });
    expect(result.data.resume.personal.fullName).toBe("Ananya Iyer");
    expect([...ledger.rows.values()]).toEqual(["succeeded"]);
    expect(ledger.calls[0]).toMatchObject({ op: "reserve", feature: "import" });
    expect(ledger.calls[1]).toMatchObject({ op: "complete", meta: { droppedSuggestions: 0 } });
  });
});

describe("fake import: a project's organization line", () => {
  it("puts the line under a project's name that is an organization in organization", () => {
    const text = [
      "Asha Rao",
      "asha@example.com",
      "Experience",
      "Software Intern, Bluefern",
      "- Built data pipelines",
      "Projects",
      "PRSM Vision",
      "Bluefern",
      "- Trained a CNN model for product photos",
    ].join("\n");
    const draft = fakeResumeImport(text);
    expect(draft.projects?.[0]).toMatchObject({ name: "PRSM Vision", organization: "Bluefern" });
    expect(draft.projects?.[0]?.description ?? null).toBeNull();
    expect(resumeImportTask.version).toBe(4);
    expect(resumeImportTask.instructions).toContain("never in its description");
  });
});
