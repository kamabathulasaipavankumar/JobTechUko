import { ORIGINAL_LAYOUT_SAMPLE, ORIGINAL_TEMPLATE, chooseTemplate, ResumeSchema, sampleResume, type CoverLetter } from "@jobtechuko/shared";
import { extractText, getDocumentProxy } from "unpdf";
import { expect, it } from "vitest";
import { TEMPLATE_IDS, letterFilename, letterForResume } from "./index";
import { renderCoverLetterPdf } from "./cover-letter-pdf";

const resume = ResumeSchema.parse(sampleResume);
const letter: CoverLetter = {
  v: 1, jobId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", createdAt: "2026-12-18T08:00:00Z", editedAt: null,
  source: "ai", paragraphs: ["I am applying for the role.", "I built and tested a dashboard.", "Thank you for your consideration."],
};
const today = new Date(letter.createdAt);
const normalized = (s: string) => s.replace(/\s/g, "");
it.each([...TEMPLATE_IDS, ORIGINAL_TEMPLATE])("%s produces one selectable A4 letter in Copy order", async template => {
  const doc = { ...resume, meta: chooseTemplate({ ...resume.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } }, template) };
  const rendered = await renderCoverLetterPdf(doc, letter, "Example Company", today);
  expect(rendered).toBeTruthy();
  const { totalPages, text } = await extractText(new Uint8Array(rendered!.pdf), { mergePages: true });
  expect(totalPages).toBe(1);
  expect(normalized(text)).toBe(normalized(letterForResume(doc, letter, "Example Company", today).text));
});

it("wraps long contacts and blocks oversized letters", async () => {
  const doc = structuredClone(resume);
  doc.personal.links[0]!.url = "https://example.org/" + "w".repeat(130);
  // A single URL wider than A4 even at 8pt cannot be split or clipped.
  expect(await renderCoverLetterPdf(doc, letter)).toBeNull();
  doc.personal.links[0]!.url = "https://example.org/" + "w".repeat(48);
  expect(await renderCoverLetterPdf(doc, letter)).toBeTruthy();
  expect(await renderCoverLetterPdf(doc, { ...letter, paragraphs: ["A", "Evidence. ".repeat(950), "C"] })).toBeNull();
}, 20000);

it("sanitizes filename parts and skips absent fields", () => {
  expect(letterFilename("Ananya Iyer", "A/B", "Dev?")).toBe("Ananya_Iyer_Cover_Letter_A_B_Dev.pdf");
  expect(letterFilename("Ananya")).toBe("Ananya_Cover_Letter.pdf");
});

it("tightens a marginal letter without dropping below readable floors", async () => {
  const doc = { ...resume, meta: { ...resume.meta, templateId: "classic" as const } };
  const result = await renderCoverLetterPdf(doc, { ...letter, paragraphs: ["Opening.", "I built and tested a dashboard. ".repeat(164).trim(), "Closing."] });
  expect(result?.spacing).toBe(1.2);
  expect(result?.size).toBeGreaterThanOrEqual(8);
});

it.each([...TEMPLATE_IDS, ORIGINAL_TEMPLATE])("%s keeps long contacts whole below a multi-line name", async template => {
  const doc = structuredClone(resume);
  doc.meta = chooseTemplate({ ...doc.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } }, template);
  doc.personal.fullName = "Ananya Kiran Lakshmi Sanjana Divya Radhika Shreya Venkataraman Krishnamurthy";
  doc.personal.email = "ananya.venkataraman.engineering.team@example-systems.example";
  doc.personal.links[0]!.url = "https://www.linkedin.com/in/ananya-kiran-venkataraman-engineer-k/";
  const rendered = await renderCoverLetterPdf(doc, letter, "Example Company", today);
  expect(rendered).toBeTruthy();
  const pdf = await getDocumentProxy(new Uint8Array(rendered!.pdf));
  try {
    const { items, styles } = await (await pdf.getPage(1)).getTextContent();
    const lines = new Map<number, { text: string; top: number; bottom: number }>();
    for (const item of items) {
      if (!("str" in item) || !item.str.trim()) continue;
      const baseline = item.transform[5]!;
      const face = styles[item.fontName]!;
      const line = lines.get(baseline) ?? { text: "", top: -Infinity, bottom: Infinity };
      line.text += item.str;
      line.top = Math.max(line.top, baseline + face.ascent * item.height);
      line.bottom = Math.min(line.bottom, baseline + face.descent * item.height);
      lines.set(baseline, line);
    }
    const rows = [...lines.values()];
    const date = rows.findIndex(row => row.text.includes("December"));
    expect(date).toBeGreaterThanOrEqual(4);
    for (let i = 1; i <= date; i++) expect(rows[i - 1]!.bottom).toBeGreaterThanOrEqual(rows[i]!.top);
    const header = rows.slice(0, date);
    for (const item of letterForResume(doc, letter).header.contacts) {
      expect(header.some(row => normalized(row.text).includes(normalized(item)))).toBe(true);
    }
    expect(header.some(row => row.text.includes("https://") || row.text.trim() === "k")).toBe(false);
  } finally {
    await pdf.cleanup();
  }
});
