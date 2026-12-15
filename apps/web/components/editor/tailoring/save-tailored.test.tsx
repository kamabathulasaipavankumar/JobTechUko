import { type JobMatch, ResumeSchema, sampleResume as sampleInput } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { changeLines, SaveTailored } from "./save-tailored";

const sampleResume = ResumeSchema.parse(sampleInput);
const job = { id: "00000000-0000-4000-8000-000000000001", title: "Frontend Developer", company: "Example Corp" };
const match = (score: number | null) => ({ score, terms: [], soft: [], generic: [] }) as unknown as JobMatch;

const bar = (applied: number) =>
  renderToStaticMarkup(
    <SaveTailored
      base={sampleResume}
      tailored={sampleResume}
      applied={applied}
      job={job}
      baseMatch={match(50)}
      tailoredMatch={match(58)}
      gains={[]}
      saving={false}
      error={null}
      onSave={() => {}}
    />,
  );

describe("SaveTailored", () => {
  it("can't save before a change is accepted", () => {
    const html = bar(0);
    expect(html).toContain("Accept at least one change to save a tailored copy.");
    expect(html).toContain("Accept a change to save."); // phones
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Save as new resume"/);
  });

  it("shows the accepted count and the match before and after", () => {
    const html = bar(2);
    expect(html).toContain(" · match 50 → 58"); // sm and up
    expect(html).toContain(" · 50→58"); // phones: one line with the Save button
    expect(html).toContain('<span class="font-semibold">2 changes</span>');
    expect(html).toContain("2 changes accepted. Match with this job: 50 to 58, up 8");
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Save as new resume"/);
    expect(html).toMatch(/aria-label="Save as new resume"[^>]*>.*<span class="sm:hidden">Save<\/span>/);
  });
});

describe("changeLines", () => {
  it("names each kind of change and each term gained", () => {
    const tailored = structuredClone(sampleResume);
    tailored.summary = `${sampleResume.summary ?? ""} Builds React interfaces.`;
    expect(changeLines(sampleResume, tailored, [{ key: "react", term: "React", from: 0.6, to: 1, via: "summary" }])).toEqual({
      lines: ["Summary rewritten for this job"],
      details: ["“React” now in your summary"],
    });
  });

  it("groups new skills without repeating them as score gains", () => {
    const tailored = structuredClone(sampleResume);
    tailored.skills[0]!.skills.push("Claude (basic)", "GitHub Copilot");
    const result = changeLines(sampleResume, tailored, [
      { key: "claude", term: "Claude", from: 0, to: 1, via: "skills" },
      { key: "github copilot / gemini", term: "GitHub Copilot / Gemini", from: 0, to: 1, via: "skills" },
    ]);
    expect(result.lines).toContain("Skills added (2)");
    expect(result.details).toEqual(["Claude (basic)", "GitHub Copilot"]);
  });
});
