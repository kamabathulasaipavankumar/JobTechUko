import { ResumeSchema, sampleResume, type CoverLetter } from "@jobtechuko/shared";
import { letterForResume } from "@jobtechuko/templates";
import { renderCoverLetterPdf } from "@jobtechuko/templates/cover-letter-pdf";
import { extractRawText } from "mammoth";
import { extractText } from "unpdf";
import { expect, it } from "vitest";
import { renderWord } from "./docx";

it("exports identical ordered text to Word, PDF and Copy with wrapped contacts", async () => {
  const resume = ResumeSchema.parse(sampleResume);
  resume.personal.email = "ananya.venkataraman.engineering.team@example-systems.example";
  const draft: CoverLetter = {
    v: 1, jobId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", source: "ai", editedAt: null,
    createdAt: "2026-12-18T08:00:00Z", paragraphs: ["Opening.", "I built a dashboard.", "Thank you."],
  };
  const args = [resume, draft, "Example & Co", new Date(draft.createdAt), "R&D Engineer"] as const;
  const copy = letterForResume(...args).text;
  const result = await renderCoverLetterPdf(...args);
  expect(result!.rows.length).toBeGreaterThan(1);
  const buffer = await renderWord(result!.letter, result!.size);
  const word = await extractRawText({ buffer });
  const pdf = await extractText(new Uint8Array(result!.pdf), { mergePages: true });
  const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
  expect(word.value).not.toContain("data-find");
  expect(pdf.text).not.toContain("data-find");
  expect(normalize(word.value)).toBe(normalize(copy));
  expect(normalize(pdf.text)).toBe(normalize(copy));
  expect(copy).toContain("Subject: Application for R&D Engineer");
});
