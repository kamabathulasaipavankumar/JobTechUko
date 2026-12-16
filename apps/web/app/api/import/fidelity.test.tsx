import { fakeResumeImport } from "@jobtechuko/ai";
import { finishImport, normalizeExtractedText, parseStoredResume, redactContacts } from "@jobtechuko/shared";
import { ResumeTemplate } from "@jobtechuko/templates";
import { renderResumePdf } from "@jobtechuko/templates/pdf";
import { renderToStaticMarkup } from "react-dom/server";
import { extractText } from "unpdf";
import { expect, it, vi } from "vitest";
import { fidelityPdf } from "@/test/fixtures/import/fixtures";
import { extractResumeText } from "@/lib/import/extract";

vi.mock("server-only", () => ({}));

it("keeps the synthetic PDF's headline, phone, dates and bullet through fake AI, review, reload, HTML and PDF", async () => {
  const sourceText = normalizeExtractedText((await extractResumeText(fidelityPdf())).text);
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
});
