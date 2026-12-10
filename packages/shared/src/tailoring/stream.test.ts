import { describe, expect, it } from "vitest";
import { emptyDropReasons } from "../ai/analysis";
import { parseMatchEvent, parseProposalsEvent } from "./stream";

const extraction = {
  isJobDescription: true,
  role: "Software Engineer",
  company: null,
  seniority: "fresher",
  mustHave: ["Node.js"],
  niceToHave: [],
  responsibilities: [],
  keywords: [],
};

describe("tailoring stream events", () => {
  it("parses progress, done and error lines; anything else is null", () => {
    expect(parseMatchEvent('{"type":"progress","step":"answered"}')).toEqual({ type: "progress", step: "answered" });
    const done = { type: "done", job: { id: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c", title: "Software Engineer", company: null }, extraction, reused: true };
    expect(parseMatchEvent(JSON.stringify(done))).toEqual(done);
    expect(parseMatchEvent('{"type":"error","error":"Busy","code":"ai:rate_limited"}')).toMatchObject({ type: "error" });
    for (const junk of ["", "not json", '{"type":"progress","step":"cooking"}', '{"type":"done"}']) expect(parseMatchEvent(junk)).toBeNull();
  });

  it("a proposals done event carries stored suggestions (reorders included) and drop counts", () => {
    const event = {
      type: "done",
      suggestions: [{ id: "r1", op: "reorder", target: { section: "projects", field: "items" }, before: ["a", "b"], after: ["b", "a"], reason: "x", priority: "high" }],
      dropped: 1,
      dropReasons: { ...emptyDropReasons(), jdSkillNotInResume: 1 },
    };
    expect(parseProposalsEvent(JSON.stringify(event))).toEqual(event);
  });
});
