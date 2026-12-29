import { fakeResumeImport } from "@jobtechuko/ai";
import { finishImport, normalizeExtractedText, parseStoredResume, redactContacts } from "@jobtechuko/shared";
import { ResumeTemplate } from "@jobtechuko/templates";
import { renderResumePdf } from "@jobtechuko/templates/pdf";
import { renderToStaticMarkup } from "react-dom/server";
import { extractText } from "unpdf";
import { expect, it, vi } from "vitest";
import { oneColumnPdf } from "@/test/fixtures/import/fixtures";
import { extractResumeText } from "@/lib/import/extract";

vi.mock("server-only", () => ({}));

// Both render PDFs with react-pdf: ~1 s alone, over 5 s under a full parallel `pnpm test`.
it("keeps the synthetic PDF's headline, phone, dates and bullet through fake AI, review, reload, HTML and PDF", async () => {
  // Exercise every checked field without laying out unrelated resume sections.
  const fixture = oneColumnPdf(`Ananya Iyer
Final-year B.Tech CSE student · Aspiring backend developer
ananya.iyer@example.com | +91-9876543210
EDUCATION
PSG College of Technology
B.Tech
Aug 2022 – May 2026
EXPERIENCE
Backend Developer Intern, Example Fintech Pvt. Ltd., Bengaluru
May 2025 to July 2025
PROJECTS
CampusConnect
• Used by 400+ students across two batches.`);
  const sourceText = normalizeExtractedText((await extractResumeText(fixture)).text);
  const { text, values } = redactContacts(sourceText);
  expect(text).not.toContain("9876543210");
  const { resume } = finishImport(fakeResumeImport(text), { values, sourceText, truncated: false, newId: () => crypto.randomUUID() });
  // The fake provider deliberately leaves this required field empty for review.
  resume.experience[0]!.role = "Backend Developer Intern";
  const saved = parseStoredResume(JSON.parse(JSON.stringify(resume)));
  if (!saved.success) throw saved.error;
  const html = renderToStaticMarkup(<ResumeTemplate resume={saved.data} embedded />);
  const pdf = await renderResumePdf(saved.data);
  const output = await extractText(new Uint8Array(pdf), { mergePages: true });
  expect(renderToStaticMarkup(<ResumeTemplate resume={saved.data} />)).toContain("tel:+919876543210");
  for (const literal of [
    "Final-year B.Tech CSE student · Aspiring backend developer", "+91-9876543210",
    "Aug 2022 – May 2026", "May 2025 to July 2025", "Used by 400+ students across two batches.",
  ]) {
    expect(sourceText).toContain(literal);
    expect(html).toContain(literal);
    expect(output.text.replace(/\s+/g, " ")).toContain(literal);
  }
}, 30_000);

it("restores complete qualifications and locations and prints each institution once in HTML and PDF", async () => {
  const fixture = oneColumnPdf(`Sample Student
Bengaluru, India | sample@example.com
Education
Master of Computer Applications (MCA) — Example Institute
B.Sc. (Mathematics and Computer Science) — Example College
Example University
Experience
Example Labs | Bengaluru, India`);
  const sourceText = normalizeExtractedText((await extractResumeText(fixture)).text);
  // Simulate the incomplete fields returned by a provider, including a repeated board.
  const { resume } = finishImport({
    personal: { fullName: "Sample Student", city: "Bengaluru" },
    education: [
      { degree: "Master of Computer Applications", institution: "Example Institute", boardOrUniversity: "Example Institute" },
      { degree: "B.Sc.", fieldOfStudy: "Mathematics and Computer Science", institution: "Example College", boardOrUniversity: "Example University" },
    ],
    experience: [{ organization: "Example Labs", location: "Bengaluru" }],
  }, { sourceText, values: {}, truncated: false, newId: () => crypto.randomUUID() });
  expect(resume.personal.city).toBe("Bengaluru, India");
  expect(resume.experience[0]!.location).toBe("Bengaluru, India");
  const html = renderToStaticMarkup(<ResumeTemplate resume={resume} embedded />);
  const pdf = await renderResumePdf(resume);
  const output = await extractText(new Uint8Array(pdf), { mergePages: true });
  for (const text of [html, output.text.replace(/\s+/g, " ")]) {
    expect(text).toContain("Master of Computer Applications (MCA)");
    expect(text).toContain("B.Sc. (Mathematics and Computer Science)");
    expect(text.match(/Example Institute/g)).toHaveLength(1);
    expect(text.match(/Example University/g)).toHaveLength(1);
    expect(text.match(/Bengaluru, India/g)).toHaveLength(2);
  }
}, 30_000);
