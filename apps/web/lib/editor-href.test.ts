import { describe, expect, it } from "vitest";
import { applicationDraftsHref, editorHref, editorQuery } from "./editor-href";

const params = (query: string) => Object.fromEntries(new URLSearchParams(query));

describe("editorQuery: each param only in its own mode", () => {
  it("Edit: the section, no view", () => {
    expect(editorQuery({ view: "edit", section: "projects" })).toBe("?section=projects");
    expect(editorQuery({ view: "edit", section: "personal" })).toBe("");
    expect(editorQuery({})).toBe("");
  });

  it("the phone's Preview tab keeps Edit's section", () => {
    expect(params(editorQuery({ view: "preview", section: "projects" }))).toEqual({ view: "preview", section: "projects" });
  });

  it("other modes drop the section (the CI case: Edit on Projects -> Tailor to job)", () => {
    expect(editorQuery({ view: "tailoring", section: "projects" })).toBe("?view=tailoring");
    expect(editorQuery({ view: "analysis", section: "projects" })).toBe("?view=analysis");
    expect(editorQuery({ view: "chat", section: "skills" })).toBe("?view=chat");
    expect(editorQuery({ view: "design", section: "skills" })).toBe("?view=design");
  });

  it("job only in Tailoring", () => {
    expect(params(editorQuery({ view: "tailoring", job: "j1", section: "projects" }))).toEqual({ view: "tailoring", job: "j1" });
    expect(editorQuery({ view: "edit", job: "j1", section: "projects" })).toBe("?section=projects");
    expect(editorQuery({ view: "analysis", job: "j1" })).toBe("?view=analysis");
  });

  it("encodes values", () => {
    expect(params(editorQuery({ view: "tailoring", job: "a&b=c" }))).toEqual({ view: "tailoring", job: "a&b=c" });
  });
});

describe("editorHref", () => {
  it("is the resume path plus the query", () => {
    expect(editorHref("r1")).toBe("/resume/r1");
    expect(editorHref("r1", { view: "analysis" })).toBe("/resume/r1?view=analysis");
  });
});

describe("applicationDraftsHref (Next: draft an application email)", () => {
  it("opens the copy's Tailoring mode at the Application drafts card", () => {
    expect(applicationDraftsHref("c1")).toBe("/resume/c1?view=tailoring#application-drafts");
  });
});
