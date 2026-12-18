import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { checkNeverInvent, corpusHas, resumeCorpus } from "./never-invent";

// The sample resume with a style set (meta.style.bodySize 90) and an experience type.
const resume = ResumeSchema.parse({ ...sampleResume, meta: { ...ResumeSchema.parse(sampleResume).meta, style: { bodySize: 90 } } });
const summary = (after: string) =>
  checkNeverInvent(resume, { op: "replace", target: { section: "summary", field: "summary" }, before: resume.summary!, after, reason: "" });

describe("resumeCorpus: only what the student sees", () => {
  const corpus = resumeCorpus(resume);

  it("leaves out ids, enum values, the schema version and meta", () => {
    for (const hidden of ["edu-1", "exp-1", "link-github", "class_12", "first-step", "classic", "positionsofresponsibility"]) {
      expect(corpus, hidden).not.toContain(hidden);
    }
    expect(corpusHas(corpus, "90")).toBe(false); // meta.style.bodySize
  });

  it("shows enum values as their labels", () => {
    expect(corpusHas(corpus, "class xii")).toBe(true);
    expect(corpusHas(corpus, "internship")).toBe(true);
    expect(corpusHas(corpus, "cgpa")).toBe(true);
  });

  it("keeps every visible fact: names, dates, scores, links", () => {
    for (const shown of ["ananya iyer", "psg college of technology", "2022-08", "8.6", "92.4", "400+", "https://github.com/example", "nptel"]) {
      expect(corpusHas(corpus, shown), shown).toBe(true);
    }
  });
});

describe("never-invent: a number only an id or enum holds isn't stated", () => {
  it("rejects '12' and '1' and a style number", () => {
    expect(summary("Built 12 REST endpoints in Node.js.")).toMatchObject({ ok: false, reason: "number", found: ["12"] });
    expect(summary("Completed 1 internship building REST APIs in Node.js.")).toMatchObject({ ok: false, reason: "number" });
    expect(summary("Scored 90 in data structures.")).toMatchObject({ ok: false, reason: "number" });
  });

  it("still accepts numbers and labels the resume shows", () => {
    expect(summary("B.Tech student with a CGPA of 8.6 whose portal is used by 400+ students.")).toEqual({ ok: true });
    expect(summary("Completed Class XII at Kendriya Vidyalaya, Coimbatore.")).toEqual({ ok: true });
  });
});
