import { ResumeSchema, emptyDropReasons, emptyInvalidTargetCounts, emptyNeverInventCounts, sampleResume, type EditCore } from "@resumora/shared";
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
    const { kept, dropped } = filterSuggestions(resume(), [replace("Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, cutting load by [X]%.")]);
    expect(dropped).toBe(0);
    expect(kept).toEqual([expect.objectContaining({ id: "s1", op: "replace" })]);
  });

  it("drops invented facts, stale text, unknown targets and duplicates, and counts them by reason", () => {
    const VALID = "Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";
    const { kept, dropped, reasons, invalidTargets, neverInventChecks } = filterSuggestions(resume(), [
      replace("Built 6 REST endpoints in Node.js/Express at Google for a UPI dashboard."), // invents an employer
      replace("Built 17 REST endpoints in Node.js/Express."), // invents a number
      replace("Developed REST endpoints.", "Some text that isn't there"), // stale
      replace("Developed REST endpoints.", BULLET, "no-such-item"), // wrong id, but the text pins the item: repaired, then never-drop (lost 6, Node.js/Express)
      replace(VALID), // valid
      replace(VALID), // duplicate
      { op: "replace", target: { section: "personal", field: "headline" }, before: sampleResume.personal.headline, after: "x".repeat(200), reason: "r" }, // too long once applied
      replace("Developed 6 REST endpoints with modern backend tools for a UPI reconciliation dashboard."), // drops Node.js/Express
      replace("Developed REST endpoints.", "Text that is nowhere in the resume.", "no-such-item"), // unknown item
      replace("Built 6 high-traffic REST endpoints in Node.js/Express for a UPI reconciliation dashboard."), // unverifiable praise
    ]);
    expect(kept.map((k) => k.id)).toEqual(["s5"]);
    expect(dropped).toBe(9);
    expect(reasons).toEqual({ ...emptyDropReasons(), neverInventNumber: 1, neverInventTerm: 1, unverifiedClaim: 1, neverDrop: 2, invalidTarget: 3, duplicate: 1 });
    expect(invalidTargets).toEqual({ ...emptyInvalidTargetCounts(), beforeMismatch: 1, itemNotFound: 1, invalidResult: 1 });
    expect(neverInventChecks).toEqual({ ...emptyNeverInventCounts(), number: 1, properNoun: 1 });
  });

  it("the two reported cases are dropped as never-drop; rewrites that keep every term are kept", () => {
    const AFORV = "Built responsive web pages with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap.";
    const NINESTARS = "Designed a reusable, scalable component architecture in React for the document workflow dashboard.";
    const doc = ResumeSchema.parse({
      ...sampleResume,
      experience: [
        { id: "aforv", type: "internship", role: "Frontend Developer Intern", organization: "AFORV", bullets: [AFORV] },
        { id: "ninestars", type: "full_time", role: "Software Engineer", organization: "Ninestars", bullets: [NINESTARS] },
      ],
    });
    const { kept, reasons } = filterSuggestions(doc, [
      replace("Built responsive web pages with modern UI frameworks.", AFORV, "aforv"),
      replace("Designed React components for the document workflow dashboard.", NINESTARS, "ninestars"),
      replace("Created responsive web pages with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap for [N] users.", AFORV, "aforv"),
      replace("Engineered a reusable, scalable component architecture in React for the document workflow dashboard.", NINESTARS, "ninestars"),
    ]);
    expect(kept.map((k) => k.id)).toEqual(["s3", "s4"]);
    expect(reasons.neverDrop).toBe(2);
  });

  it("cuts an unverified outcome clause and keeps the suggestion; drops one that was only a clause", () => {
    const { kept, dropped, reasons } = filterSuggestions(resume(), [
      replace("Designed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, enabling real-time transaction matching."),
      replace(`${BULLET.replace(/\.$/, "")}, improving performance.`), // only the clause is new
      replace("Developed REST endpoints, improving speed.", "Some text that isn't there"), // stale first: invalidTarget
    ]);
    expect(kept).toEqual([
      expect.objectContaining({ id: "s1", after: "Designed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard." }),
    ]);
    expect(dropped).toBe(2); // removed suggestions only; the cut one was kept
    expect(reasons).toMatchObject({ unverifiedOutcome: 2, invalidTarget: 1 });
  });

  it("drops added lines (addedItem) and one-word rewrites (badRewrite) before any text check; skill additions stay", () => {
    const { kept, dropped, reasons } = filterSuggestions(resume(), [
      // A coursework line nobody wrote: counted as addedItem, not as an invented term.
      { op: "add", target: { section: "education", itemId: "edu-1", field: "highlights" }, after: "Relevant coursework: Data Structures, Operating Systems.", reason: "r" },
      { op: "add", target: { section: "experience", itemId: "exp-1", field: "bullets" }, after: "Wrote unit tests for the reconciliation dashboard.", reason: "r" },
      replace("Express"), // one word for a whole bullet
      { op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after: "Supabase", reason: "r" }, // in a tech stack: fine
      { op: "add", target: { section: "education", itemId: "no-such-item", field: "highlights" }, after: "Coursework.", reason: "r" }, // invalid target first
    ]);
    expect(kept.map((k) => k.after)).toEqual(["Supabase"]);
    expect(dropped).toBe(4);
    expect(reasons).toEqual({ ...emptyDropReasons(), addedItem: 2, badRewrite: 1, invalidTarget: 1 });
  });
});
