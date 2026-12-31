import { describe, expect, it } from "vitest";
import { linkLabelFor, normalizePhone } from "../format/contact";
import { sampleResumeText } from "../fixtures/sample-resume-text";
import { ResumeSchema } from "../schemas/resume";
import { ImportDraftSchema, type ImportDraft } from "./draft";
import { groundDraft, isGrounded, indexSource } from "./ground";
import { draftToResume, guessEducationLevel, parseLooseDate } from "./map";
import { finishImport } from "./pipeline";
import { redactContacts, restoreContacts } from "./redact";
import { capImportText, looksScanned, normalizeExtractedText } from "./text";

const counter = () => {
  let n = 0;
  return () => `id-${++n}`;
};

describe("redactContacts / restoreContacts", () => {
  it("replaces emails, phones and links, and the AI text contains none of them", () => {
    const { text, values } = redactContacts(sampleResumeText);
    expect(text).not.toMatch(/example\.com|98765|github\.com|linkedin\.com/);
    expect(text).toContain("[EMAIL_1] | [PHONE_1] | Coimbatore");
    expect(text).toContain("[LINK_1] | [LINK_2]");
    expect(values).toEqual({
      "[EMAIL_1]": "ananya.iyer@example.com",
      "[PHONE_1]": "+91 98765 43210",
      "[LINK_1]": "github.com/example",
      "[LINK_2]": "https://www.linkedin.com/in/example",
    });
  });

  it("gives the same value the same placeholder, and restores it everywhere", () => {
    const { text, values } = redactContacts("Mail A@x.in or a@x.in. Call 98765 43210, +91-98765-43210 or 09876543210.");
    expect(text).toBe("Mail [EMAIL_1] or [EMAIL_1]. Call [PHONE_1], [PHONE_1] or [PHONE_1].");
    const restored = restoreContacts({ a: "[EMAIL_1]", b: ["Write to [EMAIL_1] now"], c: "[PHONE_1]" }, values);
    expect(restored.value).toEqual({ a: "A@x.in", b: ["Write to A@x.in now"], c: "98765 43210" });
    expect(restored.unknown).toBe(0);
  });

  it("doesn't touch years, CGPA, percentages, date ranges or tech names", () => {
    const input = "CGPA 8.6/10, 92.4%, 2019 - 2023, 2022-2026, Node.js, ASP.NET, socket.io, Class XII 2022, Roll 123456";
    expect(redactContacts(input)).toEqual({ text: input, values: {} });
  });

  it("finds links with and without a scheme, and keeps trailing punctuation outside", () => {
    const { text, values } = redactContacts("See https://ananya.dev/work, linkedin.com/in/ana. Also www.site.in and portfolio.me/x");
    expect(text).toBe("See [LINK_1], [LINK_2]. Also [LINK_3] and [LINK_4]");
    expect(values["[LINK_1]"]).toBe("https://ananya.dev/work");
    expect(values["[LINK_2]"]).toBe("linkedin.com/in/ana");
  });

  it("treats http/https/www variants of one link as the same", () => {
    const { text } = redactContacts("github.com/ana and https://github.com/ana/ and www.github.com/ana");
    expect(text).toBe("[LINK_1] and [LINK_1] and [LINK_1]");
  });

  it("removes placeholders the model made up, and counts them", () => {
    const { values } = redactContacts("a@b.co");
    const restored = restoreContacts({ email: "[EMAIL_1]", phone: "[PHONE_7]", note: "Call [PHONE_2] now" }, values);
    expect(restored.value).toEqual({ email: "a@b.co", phone: "", note: "Call now" });
    expect(restored.unknown).toBe(2);
  });

  it("finds international numbers", () => {
    expect(redactContacts("Phone: +44 20 7946 0958").text).toBe("Phone: [PHONE_1]");
  });
});

describe("grounding (never invent)", () => {
  const source = indexSource(sampleResumeText);

  it("keeps values from the text, including light reformatting", () => {
    expect(isGrounded("PSG College of Technology", source)).toBe(true);
    expect(isGrounded("Computer Science & Engineering", source)).toBe(true);
    expect(isGrounded("Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes", source)).toBe(true);
    expect(isGrounded("C++", indexSource("Skills: C, C++, Java"))).toBe(true);
  });

  it("rejects new numbers, rewrites and invented terms", () => {
    expect(isGrounded("Used by 500+ students", source)).toBe(false);
    expect(isGrounded("Bachelor of Technology", source)).toBe(false);
    expect(isGrounded("Kubernetes", source)).toBe(false);
    expect(isGrounded("Spearheaded a cross-functional initiative", source)).toBe(false);
  });

  it("drops ungrounded values from a draft and counts them", () => {
    const draft: ImportDraft = {
      personal: { fullName: "Ananya Iyer", headline: "Senior Engineer at Google" },
      education: [
        {
          institution: "IIT Bombay",
          degree: "B.Tech",
          dates: { start: "Aug 2022", end: "2027" },
          score: { type: "cgpa", value: 9.1 },
          highlights: ["Dean's list"],
        },
      ],
      skills: [{ category: "Cloud & DevOps", skills: ["Java", "Kubernetes"] }],
    };
    const { draft: out, dropped } = groundDraft(draft, sampleResumeText);
    expect(out.personal?.fullName).toBe("Ananya Iyer");
    expect(out.personal?.headline).toBeNull();
    expect(out.education?.[0]).toMatchObject({ institution: null, degree: "B.Tech", score: null, highlights: [] });
    expect(out.education?.[0]?.dates).toMatchObject({ start: "Aug 2022", end: null });
    // The category label is exempt; the invented skill isn't.
    expect(out.skills?.[0]).toEqual({ category: "Cloud & DevOps", skills: ["Java"] });
    expect(dropped).toBe(6);
  });
});

describe("draftToResume", () => {
  it("parses loose dates", () => {
    expect(parseLooseDate("Aug 2022")).toBe("2022-08");
    expect(parseLooseDate("September, 2023")).toBe("2023-09");
    expect(parseLooseDate("6/2024")).toBe("2024-06");
    expect(parseLooseDate("2024/11")).toBe("2024-11");
    expect(parseLooseDate("2022")).toBe("2022");
    expect(parseLooseDate("2025-07")).toBe("2025-07");
    expect(parseLooseDate("Summer 2023")).toBeUndefined();
    expect(parseLooseDate("13/2023")).toBeUndefined();
  });

  it("guesses Indian education levels from the degree text", () => {
    expect(guessEducationLevel("Class X")).toBe("class_10");
    expect(guessEducationLevel("SSLC")).toBe("class_10");
    expect(guessEducationLevel("HSC")).toBe("class_12");
    expect(guessEducationLevel("Intermediate (MPC)")).toBe("class_12");
    expect(guessEducationLevel("B.Tech")).toBe("undergraduate");
    expect(guessEducationLevel("MBA")).toBe("postgraduate");
    expect(guessEducationLevel("Diploma in Civil")).toBe("diploma");
    expect(guessEducationLevel(null, "St. Mary's")).toBe("other");
  });

  it("adds ids, normalizes contacts, labels links and keeps missing fields empty", () => {
    const { resume, stats } = draftToResume(
      {
        personal: {
          fullName: " Ananya Iyer ",
          email: "ananya.iyer@example.com",
          phone: "98765 43210",
          links: [{ url: "github.com/example" }, { label: "My site", url: "https://ananya.dev" }],
        },
        education: [{ degree: "B.Tech", dates: { start: "Aug 2022", end: "Present" }, score: { type: "cgpa", value: "8.6" } }],
        experience: [{ organization: "Example Fintech", bullets: ["Built APIs", " "] }],
        projects: [{ name: "CampusConnect", dates: null }],
        skills: [{ category: null, skills: ["Java", ""] }, { category: "Empty", skills: [] }],
        languages: [{ name: "Tamil", proficiency: "native" }],
      },
      { newId: counter() },
    );
    expect(resume.personal).toMatchObject({
      fullName: "Ananya Iyer",
      phone: "+919876543210",
      links: [
        { id: "id-1", label: "GitHub", url: "https://github.com/example" },
        { id: "id-2", label: "My site", url: "https://ananya.dev" },
      ],
    });
    expect(resume.education[0]).toMatchObject({
      level: "undergraduate",
      institution: "",
      dates: { start: "2022-08", current: true },
      score: { type: "cgpa", value: 8.6, outOf: 10 },
    });
    // No type in the file: left unset for the student to choose, never a guessed internship.
    expect(resume.experience[0]).toMatchObject({ role: "", bullets: ["Built APIs"] });
    expect(resume.experience[0]!.type).toBeUndefined();
    expect(resume.skills).toEqual([{ id: expect.any(String), category: "Skills", skills: ["Java"] }]);
    expect(stats.undated).toBe(2);
    expect(stats.undatedSection).toBe("experience");
    // Incomplete until the student fills in the institution and role.
    expect(ResumeSchema.safeParse(resume).success).toBe(false);
  });

  it("caps lists to the editor's limits and reports where", () => {
    const { resume, stats } = draftToResume(
      { experience: [{ role: "Intern", organization: "X", bullets: Array.from({ length: 12 }, (_, i) => `Bullet ${i}`) }] },
      { newId: counter() },
    );
    expect(resume.experience[0]!.bullets).toHaveLength(8);
    expect(stats.clipped).toEqual(["experience"]);
  });
});

describe("finishImport", () => {
  it("restores, grounds and maps a full draft into a valid resume with warnings", () => {
    const { text, values } = redactContacts(sampleResumeText);
    expect(text).not.toContain("@");
    const aiOutput = ImportDraftSchema.parse({
      personal: {
        fullName: "Ananya Iyer",
        email: "[EMAIL_1]",
        phone: "[PHONE_1]",
        city: "Coimbatore",
        state: "Tamil Nadu",
        links: [{ label: null, url: "[LINK_1]" }, { label: null, url: "[LINK_2]" }, { label: null, url: "[LINK_9]" }],
      },
      education: [
        {
          level: "undergraduate",
          institution: "PSG College of Technology",
          degree: "B.Tech",
          dates: { start: "Aug 2022", end: "May 2026" },
          score: { type: "cgpa", value: 8.6, outOf: 10 },
        },
      ],
      experience: [
        {
          type: "internship",
          role: "Backend Developer Intern",
          organization: "Example Fintech Pvt. Ltd.",
          dates: null,
          bullets: ["Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard."],
        },
      ],
      skills: [{ category: "Languages", skills: ["TypeScript", "Java"] }],
    });
    const result = finishImport(aiOutput, { values, sourceText: sampleResumeText, truncated: false, newId: counter() });
    expect(result.resume.personal.email).toBe("ananya.iyer@example.com");
    expect(result.resume.personal.phone).toBe("+919876543210");
    expect(result.resume.personal.links.map((l) => l.url)).toEqual([
      "https://github.com/example",
      "https://www.linkedin.com/in/example",
    ]);
    expect(result.dropped).toBe(1); // the made-up [LINK_9]
    expect(ResumeSchema.safeParse(result.resume).success).toBe(true);
    expect(result.warnings.map((w) => w.id)).toEqual(["undated", "dropped", "unmapped"]);
    expect(result.warnings[0]).toMatchObject({ section: "experience", message: "Couldn't find dates for 1 entry." });
  });

  it("warns about missing name, email, education and incomplete entries", () => {
    const result = finishImport(
      { experience: [{ organization: "Example Fintech Pvt. Ltd.", dates: { start: "May 2025" } }] },
      { values: {}, sourceText: sampleResumeText, truncated: true, newId: counter() },
    );
    expect(result.warnings.map((w) => w.id)).toEqual(["no-name", "no-email", "no-education", "incomplete", "untyped", "truncated", "date-display", "unmapped"]);
    expect(result.warnings.find((w) => w.id === "incomplete")?.section).toBe("experience");
    expect(result.warnings.find((w) => w.id === "no-education")).toMatchObject({
      section: "education",
      message: "No education was found. Add your highest qualification.",
    });
    expect(result.warnings.find((w) => w.id === "untyped")).toMatchObject({
      section: "experience",
      message: "Choose the type of work for 1 experience entry: full-time, internship or another.",
    });
  });
});

describe("text checks before any quota is used", () => {
  it("detects scanned / empty text", () => {
    expect(looksScanned("")).toBe(true);
    expect(looksScanned("Ananya Iyer\nResume")).toBe(true);
    expect(looksScanned(sampleResumeText)).toBe(false);
    // A real page of text spread over 5 pages is still too thin per page.
    expect(looksScanned("word ".repeat(45), 5)).toBe(true);
  });

  it("normalizes whitespace and control characters", () => {
    expect(normalizeExtractedText("A\r\n\r\n\r\n\tB\u0000  C D  \n  E")).toBe("A\n\nB C D\nE");
  });

  it("caps long text at a line break", () => {
    const text = `${"x".repeat(90)}\n${"y".repeat(50)}`;
    expect(capImportText(text, 100)).toEqual({ text: "x".repeat(90), truncated: true });
    expect(capImportText("short", 100)).toEqual({ text: "short", truncated: false });
  });
});

describe("contact helpers", () => {
  it("normalizes phones and labels links", () => {
    expect(normalizePhone("+91 98765 43210")).toBe("+919876543210");
    expect(normalizePhone("91-98765-43210")).toBe("+919876543210");
    expect(linkLabelFor("https://www.linkedin.com/in/x")).toBe("LinkedIn");
    expect(linkLabelFor("github.com/x")).toBe("GitHub");
    expect(linkLabelFor("ananya.dev")).toBe("Website");
  });
});

describe("a project's organization line", () => {
  const draft = (projects: NonNullable<ImportDraft["projects"]>, organization = "Bluefern"): ImportDraft =>
    ImportDraftSchema.parse({
      personal: { fullName: "Asha Rao", email: "asha@example.com" },
      experience: [{ type: "internship", role: "Software Intern", organization, bullets: ["Built data pipelines"] }],
      projects,
    });

  it("PRSM Vision / Bluefern: the organization, never the description", () => {
    const { resume } = draftToResume(draft([{ name: "PRSM Vision", description: "Bluefern", bullets: ["Trained a CNN model"] }]), { newId: counter() });
    expect(resume.projects[0]).toMatchObject({ name: "PRSM Vision", organization: "Bluefern" });
    expect(resume.projects[0]!.description).toBeUndefined();
    expect(ResumeSchema.safeParse(resume).success).toBe(true);
  });

  it("a company-shaped line counts even when the resume names it nowhere else; a real description stays", async () => {
    const { isOrganizationLine } = await import("./map");
    const { resume } = draftToResume(draft([{ name: "Billing Bot", description: "Example Systems Pvt. Ltd." }], "Other Co"), { newId: counter() });
    expect(resume.projects[0]).toMatchObject({ organization: "Example Systems Pvt. Ltd.", description: undefined });
    const kept = draftToResume(draft([{ name: "PRSM Vision", description: "Image search for product photos at Bluefern." }]), { newId: counter() });
    expect(kept.resume.projects[0]).toMatchObject({ description: "Image search for product photos at Bluefern." });
    expect(kept.resume.projects[0]!.organization).toBeUndefined();
    expect(isOrganizationLine("Smart attendance system", [])).toBe(false);
    expect(isOrganizationLine("IIT Madras Robotics Club", [])).toBe(true);
    // An organization the model already set is kept as is.
    const set = draftToResume(draft([{ name: "PRSM Vision", organization: "Bluefern", description: "Example Labs" }]), { newId: counter() });
    expect(set.resume.projects[0]).toMatchObject({ organization: "Bluefern", description: "Example Labs" });
  });
});
