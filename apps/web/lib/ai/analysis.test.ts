import { ResumeSchema, sampleResume, type EditCore } from "@resumora/shared";
import { describe, expect, it } from "vitest";
import { filterSuggestions } from "./analysis";

const resume = () => ResumeSchema.parse(sampleResume);
const BULLET = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";
const replace = (after: string, before = BULLET, itemId = "exp-1"): EditCore => ({
  op: "replace",
  target: { section: "experience", itemId, field: "bullets", index: 0 },
  before,
  after,
  reason: "r",
});

describe("filterSuggestions (server post-filter for AI proposals)", () => {
  it("keeps valid proposals and gives them stable ids", () => {
    const { kept, dropped } = filterSuggestions(resume(), [replace("Developed 6 REST endpoints in Node.js/Express, cutting load by [X]%.")]);
    expect(dropped).toBe(0);
    expect(kept).toEqual([expect.objectContaining({ id: "s1", op: "replace" })]);
  });

  it("drops invented facts, stale text, unknown targets and duplicates, and counts them", () => {
    const { kept, dropped } = filterSuggestions(resume(), [
      replace("Built 6 REST endpoints at Google for a UPI dashboard."), // invents an employer
      replace("Built 17 REST endpoints."), // invents a number
      replace("Developed REST endpoints.", "Some text that isn't there"), // stale
      replace("Developed REST endpoints.", BULLET, "no-such-item"), // unknown target
      replace("Developed 6 REST endpoints for a UPI reconciliation dashboard."), // valid
      replace("Developed 6 REST endpoints for a UPI reconciliation dashboard."), // duplicate
      { op: "replace", target: { section: "personal", field: "headline" }, before: sampleResume.personal.headline, after: "x".repeat(200), reason: "r" }, // too long once applied
    ]);
    expect(kept.map((k) => k.id)).toEqual(["s5"]);
    expect(dropped).toBe(6);
  });
});
