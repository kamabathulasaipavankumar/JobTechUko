import { expect, it } from "vitest";
import { signatureLines } from "../application-email/compose";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { composeCoverLetter, coverLetterHeader } from "./compose";

const resume = ResumeSchema.parse(sampleResume);
const letter = { paragraphs: ["Opening.", "Evidence.", "Closing."] };

it("uses today's Indian date on each export of the same draft and leaves email unchanged", () => {
  const before = composeCoverLetter(letter, resume, { now: new Date("2026-12-17T18:29:59Z") });
  expect(before.date).toBe("17 December 2026");
  const after = composeCoverLetter(letter, resume, {
    now: new Date("2026-12-17T18:30:00Z"), company: "Example Systems", role: "UI Engineer",
  });
  expect(after.text).toBe([
    "Ananya Iyer", "ananya.iyer@example.com | +91 98765 43210 | linkedin.com/in/example | Coimbatore, Tamil Nadu", "",
    "18 December 2026", "", "Hiring Manager", "Example Systems", "", "Subject: Application for UI Engineer", "", "Dear Hiring Manager,", "",
    "Opening.", "", "Evidence.", "", "Closing.", "", "Sincerely,", "Ananya Iyer",
  ].join("\n"));
  expect(after.header).toEqual(coverLetterHeader(resume));
  expect(letter).toEqual({ paragraphs: ["Opening.", "Evidence.", "Closing."] });
  expect(signatureLines(resume, true)).toContain("Regards,");
});

it("omits an unknown company block and unavailable contact fields", () => {
  const minimal = ResumeSchema.parse({ ...sampleResume, personal: { fullName: "Asha", email: "asha@example.org" } });
  const result = composeCoverLetter(letter, minimal, { company: " " });
  expect(result.header.contacts).toEqual(["asha@example.org"]);
  expect(result.recipient).toEqual(["Hiring Manager"]);
  expect(result.subject).toBe("Subject: Application for the advertised position");
  const other = structuredResumeWithoutLinkedIn();
  expect(coverLetterHeader(other).contacts.join("|")).not.toMatch(/github|linkedin/);
});

function structuredResumeWithoutLinkedIn() {
  const doc = ResumeSchema.parse(sampleResume);
  doc.personal.links = doc.personal.links.filter(l => l.label !== "LinkedIn");
  return doc;
}

it("preserves the imported phone and only includes a web link", () => {
  const copy = ResumeSchema.parse({ ...sampleResume, meta: { importDisplay: { phone: "+91-9876543210", dates: [] } } });
  copy.personal.links.unshift({ id: "other", label: "Other", url: "mailto:test@example.org" });
  expect(coverLetterHeader(copy).contacts).toEqual(["ananya.iyer@example.com", "+91-9876543210", "linkedin.com/in/example", "Coimbatore, Tamil Nadu"]);
});
