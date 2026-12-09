import { RESUME_SCHEMA_VERSION } from "@jobtechuko/shared";
import { describe, expect, it } from "vitest";
import { EVAL_FIXTURES } from ".";

describe("eval fixtures", () => {
  it("are four fictional resumes that parse with the shared schema", () => {
    expect(EVAL_FIXTURES.map((f) => f.name)).toEqual(["sample-plus", "mechanical", "sparse", "strong"]);
    for (const { resume } of EVAL_FIXTURES) {
      expect(resume.schemaVersion).toBe(RESUME_SCHEMA_VERSION);
      expect(resume.personal.email).toMatch(/@example\.com$/);
    }
  });

  it("cover the cases they're for", () => {
    const [, mechanical, sparse, strong] = EVAL_FIXTURES.map((f) => f.resume);
    // Non-CS, percentages only, no internship, state-board Class X and XII.
    expect(mechanical!.education.every((e) => e.score?.type === "percentage")).toBe(true);
    expect(mechanical!.experience).toEqual([]);
    expect(mechanical!.education.filter((e) => e.level === "class_10" || e.level === "class_12").map((e) => e.boardOrUniversity)).toEqual([
      "Maharashtra State Board",
      "Maharashtra State Board",
    ]);
    // Sparse: no headline or summary, one bullet in all.
    expect(sparse!.personal.headline).toBeUndefined();
    expect(sparse!.summary).toBeUndefined();
    expect([...sparse!.experience, ...sparse!.projects].flatMap((i) => i.bullets)).toHaveLength(1);
    // Strong: real metrics in every experience bullet.
    expect(strong!.experience.flatMap((e) => e.bullets).every((b) => /\d/.test(b))).toBe(true);
  });
});
