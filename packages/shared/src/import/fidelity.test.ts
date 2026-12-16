import { describe, expect, it } from "vitest";
import { parseStoredResume, ResumeSchema } from "../schemas";
import { importedDate, importedPhone, pruneImportDisplay } from "./display";
import type { ImportDraft } from "./draft";
import { finishImport } from "./pipeline";
import { redactContacts } from "./redact";

const source = `Demo Student
Backend Engineer | SDKs & APIs
student@example.com | +91-9876543210 | Pune, Maharashtra
Portfolio https://example.com/demo
I build accessible tools for students.
Demo College, B.Tech, IT, Demo University
06/2020 — 05/2024
• Won the design prize.
Developer, Demo Labs, Pune
Sept. 2024 to Current
• Shipped a keyboard-friendly editor.
Portal, Demo Club, Lead
Built a portal for students.
TypeScript PostgreSQL
2023-06 – 2024-01
• Added search.
Stack: SQL, Java
SQL Basics, Test Academy, June, 2023
Hackathon, Demo Club, 2022, Team winner
Coordinator, Tech Society, 09/2023, Managed events
Volunteer, Reading Club, 2021, Opened a library
English (fluent)`;

const draft: ImportDraft = {
  personal: { fullName: "Demo Student", headline: "Backend Engineer | SDKs & APIs",
    email: "student@example.com", phone: "+91-9876543210", city: "Pune", state: "Maharashtra",
    links: [{ label: "Portfolio", url: "https://example.com/demo" }] },
  summary: "I build accessible tools for students.",
  education: [{ level: "undergraduate", institution: "Demo College", degree: "B.Tech", fieldOfStudy: "IT",
    boardOrUniversity: "Demo University", dates: { start: "06/2020", end: "05/2024" }, highlights: ["Won the design prize."] }],
  experience: [{ role: "Developer", organization: "Demo Labs", location: "Pune", type: "full_time",
    dates: { start: "Sept. 2024", end: "Current" }, bullets: ["Shipped a keyboard-friendly editor."] }],
  projects: [{ name: "Portal", organization: "Demo Club", role: "Lead", description: "Built a portal for students.",
    techStack: ["TypeScript", "PostgreSQL"], dates: { start: "2023-06", end: "2024-01" }, bullets: ["Added search."], links: [] }],
  skills: [{ category: "Stack", skills: ["SQL", "Java"] }],
  certifications: [{ name: "SQL Basics", issuer: "Test Academy", date: "June, 2023" }],
  achievements: [{ title: "Hackathon", organization: "Demo Club", date: "2022", description: "Team winner" }],
  positionsOfResponsibility: [{ title: "Coordinator", organization: "Tech Society", date: "09/2023", description: "Managed events" }],
  extracurriculars: [{ title: "Volunteer", organization: "Reading Club", date: "2021", description: "Opened a library" }],
  languages: [{ name: "English", proficiency: "fluent" }],
};

function run(input: ImportDraft = draft, sourceText = source) {
  let n = 0;
  return finishImport(input, { sourceText, values: redactContacts(sourceText).values, newId: () => String(++n), truncated: false });
}

describe("source fidelity", () => {
  it("diffs every mapped field across import and the stored JSON round trip", () => {
    const { values } = redactContacts(source);
    expect(values["[PHONE_1]"]).toBe(draft.personal!.phone);
    const result = run({ ...draft, personal: { ...draft.personal, phone: "[PHONE_1]", email: "[EMAIL_1]" } });
    expect(result.warnings).toEqual([]);
    const saved = parseStoredResume(JSON.parse(JSON.stringify(result.resume)));
    if (!saved.success) throw saved.error;
    const { meta, schemaVersion, ...fields } = saved.data;
    expect(schemaVersion).toBe(2);
    // Ignore generated ids only. Compare the whole document, including every list and bullet.
    const content = JSON.parse(JSON.stringify(fields, (key, value) => key === "id" ? undefined : value));
    expect(content).toEqual({
      ...draft,
      personal: { ...draft.personal, phone: "+919876543210" },
      education: [{ ...draft.education![0], dates: { start: "2020-06", end: "2024-05", current: false } }],
      experience: [{ ...draft.experience![0], remote: false, dates: { start: "2024-09", current: true } }],
      projects: [{ ...draft.projects![0], dates: { start: "2023-06", end: "2024-01", current: false } }],
      certifications: [{ ...draft.certifications![0], date: "2023-06" }],
      positionsOfResponsibility: [{ ...draft.positionsOfResponsibility![0], date: "2023-09" }],
    });
    expect(importedPhone(saved.data)).toBe(draft.personal!.phone);
    expect(meta.importDisplay?.dates.map(d => d.text)).toEqual([
      "06/2020 — 05/2024", "Sept. 2024 to Current", "2023-06 – 2024-01", "June, 2023", "2022", "09/2023", "2021",
    ]);
  });

  it("binds dates to ids, respects explicit date settings and prunes edited or removed fields", () => {
    const r = run().resume;
    const job = r.experience[0]!;
    expect(importedDate(r, job)).toBe("Sept. 2024 to Current");
    r.meta.style = { dateFormat: "year" };
    expect(importedDate(r, job)).toBeUndefined();
    delete r.meta.style;
    expect(importedDate(r, { ...job, id: "different" })).toBeUndefined();
    r.personal.phone = "+918765432109";
    job.dates!.start = "2023";
    r.education = [];
    expect(importedDate(r, job)).toBeUndefined();
    expect(importedPhone(r)).toBeUndefined();
    const updated = pruneImportDisplay(r);
    expect(updated.meta.importDisplay?.phone).toBeUndefined();
    expect(updated.meta.importDisplay?.dates).toHaveLength(5);
    job.dates!.start = "2024-09";
    expect(importedDate(updated, job)).toBeUndefined();
  });

  it("restores source casing and punctuation, refuses reordered words and flags omitted lines", () => {
    const result = run({ ...draft, personal: { ...draft.personal, headline: draft.personal!.headline!.toLowerCase() },
      summary: "Students build accessible tools for I.",
      projects: [{ ...draft.projects![0], bullets: ["Added search"] }] }, source + "\n• Organised community robotics seminars.");
    expect(result.resume.personal.headline).toBe(draft.personal!.headline);
    expect(result.resume.projects[0]!.bullets).toEqual(["Added search."]);
    expect(result.resume.summary).toBeUndefined();
    expect(result.warnings.map(w => w.id)).toEqual(expect.arrayContaining(["wording-summary", "unmapped"]));
  });

  it("keeps oversized source strings for review, including link labels", () => {
    const label = "My collection of engineering articles and research papers";
    const result = run({ personal: { links: [{ label, url: "https://example.com/demo" }] } }, source + "\n" + label);
    expect(result.resume.personal.links[0]!.label).toBe(label);
    expect(ResumeSchema.safeParse(result.resume).success).toBe(false);
  });
});

describe("qualification and location boundaries", () => {
  it("restores parentheses even when the draft joined the degree with a comma", () => {
    const { resume } = run({ education: [{ degree: "B.Sc., Mathematics and Computer Science", institution: "Demo College" }] },
      "Demo College | B.Sc. (Mathematics and Computer Science)");
    expect(resume.education[0]!.degree).toBe("B.Sc. (Mathematics and Computer Science)");
  });

  it("keeps dates outside the qualification and flags competing subjects", () => {
    const input = { education: [{ degree: "B.Sc.", institution: "Demo College" }] };
    expect(run(input, "Demo College | B.Sc. (2020 – 2023)").resume.education[0]!.degree).toBe("B.Sc.");
    const ambiguous = run(input, "Demo College | B.Sc. (Physics)\nOther College | B.Sc. (Chemistry)");
    expect(ambiguous.warnings.map(w => w.id)).toContain("wording-education");
    expect(ambiguous.resume.education[0]!.degree).toBe("B.Sc.");
  });

  it("keeps the country after the state and never borrows it from a job", () => {
    const input = { personal: { city: "Bengaluru", state: "Karnataka" } };
    const result = run(input, "Demo Student | Bengaluru, Karnataka, India student@example.com");
    expect(result.resume.personal.state).toBe("Karnataka, India");
    const job = run({ personal: { city: "Bengaluru" } }, "Bengaluru\nExperience\nDemo Labs | Bengaluru, India");
    expect(job.resume.personal.city).toBe("Bengaluru");
    const conflict = run({ personal: { city: "Portland" } }, "Portland, Maine | Portland, Oregon");
    expect(conflict.resume.personal.city).toBe("Portland");
    expect(conflict.warnings.map(w => w.id)).toContain("wording-personal");
  });
});
