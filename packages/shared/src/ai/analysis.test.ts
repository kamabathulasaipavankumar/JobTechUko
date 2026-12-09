import { describe, expect, it } from "vitest";
import { StoredAnalysisSchema, emptyDropReasons } from "./analysis";

const stored = {
  version: 1,
  summary: "Good start.",
  strengths: [],
  gaps: [],
  sections: [],
  suggestions: [],
  dropped: 2,
  hash: "abc",
  model: "m",
  createdAt: "2026-11-01T10:00:00.000Z",
};

describe("StoredAnalysisSchema: analyses stored before a drop reason existed", () => {
  it("reads older dropReasons without unverifiedClaim / unverifiedOutcome / addedItem / badRewrite / overLimit (as 0) and without neverInventChecks", () => {
    // Shape stored before v7 / v8 / v9: no unverifiedClaim, unverifiedOutcome, addedItem or badRewrite.
    const old = { neverInventNumber: 1, neverInventTerm: 0, neverDrop: 1, invalidTarget: 0, duplicate: 0 };
    const parsed = StoredAnalysisSchema.parse({ ...stored, dropReasons: old });
    expect(parsed.dropReasons).toEqual({ ...emptyDropReasons(), neverInventNumber: 1, neverDrop: 1 });
    expect(parsed.dropReasons?.unverifiedOutcome).toBe(0);
    expect(parsed.dropReasons?.addedItem).toBe(0);
    expect(parsed.dropReasons?.badRewrite).toBe(0);
    expect(parsed.dropReasons?.overLimit).toBe(0);
    expect(parsed.neverInventChecks).toBeUndefined();
  });
});
