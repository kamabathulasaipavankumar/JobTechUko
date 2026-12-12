import { describe, expect, it } from "vitest";
import type { StoredSuggestion } from "../ai/analysis";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema } from "../schemas/resume";
import { acceptedEdit, buildTailored, reorderPreview } from "./accept";

const base = ResumeSchema.parse(sampleResume);
const bullet = base.experience[0]!.bullets[0]!;

const suggestions: StoredSuggestion[] = [
  {
    id: "s1",
    op: "replace",
    target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 },
    before: bullet,
    after: "Built 6 REST APIs in Node.js/Express for [N] users.",
    reason: "x",
  },
  {
    id: "s2",
    op: "replace",
    target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 },
    before: bullet,
    after: "Another version of the same bullet.",
    reason: "x",
  },
  {
    id: "r1",
    op: "reorder",
    target: { section: "experience", itemId: "exp-1", field: "bullets" },
    before: [...base.experience[0]!.bullets],
    after: [...base.experience[0]!.bullets].reverse(),
    reason: "x",
  },
];

describe("buildTailored", () => {
  it("never changes the base; a reworded bullet and a reorder of the same list are both kept", () => {
    const copy = JSON.parse(JSON.stringify(base)) as typeof base;
    const t = buildTailored(base, suggestions, [{ id: "s1", text: "Built 6 REST APIs in Node.js/Express for 400 users." }, { id: "r1" }]);
    expect(base).toEqual(copy);
    expect(t.resume.experience[0]!.bullets).toEqual([base.experience[0]!.bullets[1], "Built 6 REST APIs in Node.js/Express for 400 users."]);
    expect(t.skipped).toEqual([]);
  });

  it("skips a change that clashes with an earlier one (same bullet), instead of failing everything", () => {
    const t = buildTailored(base, suggestions, [{ id: "s1", text: "Built 6 REST APIs in Node.js/Express for 400 users." }, { id: "s2" }]);
    expect(t.applied.map((c) => c.id)).toEqual(["s1"]);
    expect(t.skipped).toEqual(["s2"]);
  });

  it("skips unknown ids (a proposal list from an older run)", () => {
    expect(buildTailored(base, suggestions, [{ id: "s9" }]).skipped).toEqual(["s9"]);
  });

  it("acceptedEdit: the student's text replaces the AI's; reorders and removes are kept as they are", () => {
    expect(acceptedEdit(suggestions[0]!, "Mine")).toMatchObject({ after: "Mine" });
    expect(acceptedEdit(suggestions[2]!, "ignored")).toBe(suggestions[2]);
  });

  it("a reworded bullet never makes the reorder of its list stale; Now/After show the new text", () => {
    const reworded = "Built 6 REST APIs in Node.js/Express for 400 users.";
    const second = base.experience[0]!.bullets[1]!;
    // Accept the text change first, then the reorder.
    const before = reorderPreview(base, suggestions, [{ id: "s1", text: reworded }], "r1");
    expect(before).toEqual({ status: "pending", now: [reworded, second], after: [second, reworded] });
    const accepted = [{ id: "s1", text: reworded }, { id: "r1" }];
    expect(reorderPreview(base, suggestions, accepted, "r1")).toEqual({ status: "accepted", now: [reworded, second], after: [second, reworded] });
    const t = buildTailored(base, suggestions, accepted);
    expect(t.skipped).toEqual([]);
    expect(t.resume.experience[0]!.bullets).toEqual([second, reworded]);
  });

  it("reorderPreview: null for a text change", () => {
    expect(reorderPreview(base, suggestions, [], "s1")).toBeNull();
  });

  it("reorder [A,B] -> [B,A] plus an accepted rewrite of A: the rewrite lands on A, now in position 2", () => {
    const [a, b] = base.experience[0]!.bullets as [string, string];
    // s1 targets index 0 (A); r1 moves A to index 1. Either accept order gives the same result.
    for (const accepted of [[{ id: "s1", text: "A rewritten for 400 users." }, { id: "r1" }], [{ id: "r1" }, { id: "s1", text: "A rewritten for 400 users." }]]) {
      const t = buildTailored(base, suggestions, accepted);
      expect(t.skipped).toEqual([]);
      expect(t.resume.experience[0]!.bullets).toEqual([b, "A rewritten for 400 users."]);
    }
    expect(a).not.toBe(b);
  });
});
