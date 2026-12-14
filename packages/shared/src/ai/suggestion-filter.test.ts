import { describe, expect, it } from "vitest";
import { emptyInvalidTargetCounts } from "../edits/diagnose";
import { emptyNeverInventCounts } from "../edits/never-invent";
import type { TextEditCore } from "../edits/schema";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { emptyDropReasons, type AnalysisSuggestion } from "./analysis";
import { filterSuggestions, postFilterAnalysis } from "./suggestion-filter";

const resume = () => ResumeSchema.parse(sampleResume);
const BULLET = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";
const replace = (after: string, before = BULLET, itemId = "exp-1"): TextEditCore => ({
  op: "replace",
  target: { section: "experience", itemId, field: "bullets", index: 0 },
  before,
  after,
  reason: "r",
});

describe("filterSuggestions (server post-filter for AI proposals)", () => {
  it("keeps valid proposals and gives them stable ids", () => {
    const { kept, dropped } = filterSuggestions(resume(), [replace("Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard used by [N] people.")]);
    expect(dropped).toBe(0);
    expect(kept).toEqual([expect.objectContaining({ id: "s1", op: "replace" })]);
  });

  it("says \"using\", never \"leveraging\", unless the student's own text does", async () => {
    const { plainVerbs } = await import("../edits/dashes");
    const { kept } = filterSuggestions(resume(), [replace("Developed 6 REST endpoints leveraging Node.js/Express for a UPI reconciliation dashboard.")]);
    expect(kept[0]?.after).toBe("Developed 6 REST endpoints using Node.js/Express for a UPI reconciliation dashboard.");
    expect(plainVerbs("Leveraged React; it leverages hooks to leverage state.", "Built it")).toBe("Used React; it uses hooks to use state.");
    expect(plainVerbs("Leveraged React", "Leveraged React hooks")).toBe("Leveraged React");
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
      replace("Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, enabling real-time transaction matching."),
      replace(`${BULLET.replace(/\.$/, "")}, improving performance.`), // only the clause is new
      replace("Developed REST endpoints, improving speed.", "Some text that isn't there"), // stale first: invalidTarget
    ]);
    expect(kept).toEqual([
      expect.objectContaining({ id: "s1", after: "Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard." }),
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

  it("normalises U+2010–U+2015 and U+2212 to '-' before every check and in the kept text", () => {
    // The model copied the bullet with U+2011 / U+2013 dashes and wrote one in the new text: still the same text, kept with "-".
    const doc = ResumeSchema.parse({ ...sampleResume, experience: [{ ...sampleResume.experience[0]!, bullets: ["Built a real-time UPI reconciliation dashboard in Node.js/Express."] }] });
    const { kept, reasons } = filterSuggestions(doc, [
      replace("Developed a real\u2011time UPI reconciliation dashboard in Node.js/Express \u2013 with [N] REST endpoints.", "Built a real\u2011time UPI reconciliation dashboard in Node.js/Express."),
    ]);
    expect(reasons).toEqual(emptyDropReasons());
    expect(kept.map((k) => [k.before, k.after])).toEqual([
      ["Built a real-time UPI reconciliation dashboard in Node.js/Express.", "Developed a real-time UPI reconciliation dashboard in Node.js/Express - with [N] REST endpoints."],
    ]);
    for (const ch of ["\u2010", "\u2012", "\u2014", "\u2015", "\u2212"]) {
      expect(filterSuggestions(doc, [replace(`Developed a real${ch}time UPI reconciliation dashboard in Node.js/Express.`, "Built a real-time UPI reconciliation dashboard in Node.js/Express.")]).kept[0]?.after).toBe(
        "Developed a real-time UPI reconciliation dashboard in Node.js/Express.",
      );
    }
  });

  it("keeps at most 8 survivors, highest priority first; extras count as overLimit (after filtering)", () => {
    const doc = ResumeSchema.parse({
      ...sampleResume,
      experience: [{ ...sampleResume.experience[0]!, bullets: Array.from({ length: 8 }, (_, n) => `Built REST endpoint number ${n + 1} in Node.js/Express.`) }],
      projects: [{ ...sampleResume.projects[0]!, bullets: ["Used by 400+ students across two batches.", "Shipped the portal in two batches."] }],
    });
    const bullet = (n: number, priority: "high" | "medium" | "low"): AnalysisSuggestion => ({
      ...replace(`Developed REST endpoint number ${n} in Node.js/Express.`, `Built REST endpoint number ${n} in Node.js/Express.`),
      target: { section: "experience", itemId: "exp-1", field: "bullets", index: n - 1 },
      priority,
    });
    const suggestions = [
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => bullet(n, "low")),
      bullet(8, "high"),
      { ...replace("Express"), priority: "high" as const }, // dropped (its bullet isn't in this resume): takes no slot
      { op: "replace", target: { section: "projects", itemId: "proj-1", field: "bullets", index: 0 }, before: "Used by 400+ students across two batches.", after: "Adopted by 400+ students across two batches.", reason: "r", priority: "medium" },
    ] as AnalysisSuggestion[];
    const { kept, dropped, reasons } = filterSuggestions(doc, suggestions);
    expect(kept).toHaveLength(8);
    expect(kept.map((k) => k.priority)).toEqual(["low", "low", "low", "low", "low", "low", "high", "medium"]); // model order kept
    expect(kept.map((k) => k.id)).not.toContain("s7"); // the last low one went
    expect(reasons).toEqual({ ...emptyDropReasons(), invalidTarget: 1, overLimit: 1 });
    expect(dropped).toBe(2);
  });

  it("postFilterAnalysis adds the wire's drops to the filter's counts", () => {
    const out = postFilterAnalysis(resume(), [replace("Express")], {
      discarded: { ...emptyInvalidTargetCounts(), fieldNotEditable: 2 },
      addedItems: 1,
      overLimit: 3,
    });
    expect(out.suggestions).toEqual([]);
    expect(out.dropReasons).toEqual({ ...emptyDropReasons(), badRewrite: 1, invalidTarget: 2, addedItem: 1, overLimit: 3 });
    expect(out.invalidTargets).toEqual({ ...emptyInvalidTargetCounts(), fieldNotEditable: 2 });
    expect(out.droppedSuggestions).toBe(7);
  });
});
