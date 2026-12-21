import { ORIGINAL_LAYOUT_SAMPLE, ORIGINAL_TEMPLATE, chooseTemplate, ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { extractText } from "unpdf";
import { expect, it } from "vitest";
import { TEMPLATE_IDS } from "./index";
import { renderCoverLetterPdf } from "./cover-letter-pdf";
import { renderResumePdf } from "./pdf";
import { inflateSync } from "node:zlib";

const words = "Application position Software platform Testing time files flow office staff letter efficient outfit";
const resume = ResumeSchema.parse({ ...sampleResume, summary: words });

async function check(pdf: Buffer) {
  const { text } = await extractText(new Uint8Array(pdf), { mergePages: true });
  // PDF.js can read multi-character ToUnicode entries. Simpler ATS readers
  // can truncate them, so check the embedded mappings as well.
  const maps = [];
  for (const stream of pdf.toString("latin1").matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
    const data = inflateSync(Buffer.from(stream[1]!, "latin1")).toString();
    if (data.includes("begincmap")) maps.push(data);
  }
  expect(maps.length).toBeGreaterThan(0);
  expect(maps.join("").replaceAll(" ", "")).not.toMatch(/<[0-9a-f]{8,}>/i);
  expect(text.replace(/\s+/g, " ")).toContain(words);
}
it("keeps the corporate letter readable by ATS", async () => {
  const result = await renderCoverLetterPdf(resume, {
    v: 1, jobId: "7d3f5a8e-1c2b-4f6a-9e8d-0a1b2c3d4e5f", source: "ai",
    createdAt: "2026-12-18T08:00:00Z", editedAt: null, paragraphs: ["Opening.", words, "Closing."],
  }, "Example", new Date(), "Software Engineer");
  await check(result!.pdf);
});

it.each([...TEMPLATE_IDS, ORIGINAL_TEMPLATE])("%s preserves words in the resume text layer", async template => {
  const doc = { ...resume, meta: chooseTemplate({ ...resume.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } }, template) };
  await check(await renderResumePdf(doc));
});
