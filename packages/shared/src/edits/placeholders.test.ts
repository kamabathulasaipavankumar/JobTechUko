import { describe, expect, it } from "vitest";
import { sampleResume } from "../fixtures/sample-resume";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { applyResumeEdits } from "./apply";
import { checkNeverInvent } from "./never-invent";
import {
  fillPlaceholders,
  findPlaceholders,
  findResumePlaceholders,
  hasPlaceholder,
  placeholderValueError,
  removePlaceholderParts,
} from "./placeholders";

const base = (): Resume => ResumeSchema.parse(sampleResume);
const BULLET_0 = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";

describe("findPlaceholders", () => {
  it("finds every [X]-style token with its kind", () => {
    const slots = findPlaceholders("Cut load time by [X]% for [N] users as [target role]");
    expect(slots.map((s) => [s.token, s.name, s.percent, s.numeric])).toEqual([
      ["[X]%", "X", true, true],
      ["[N]", "N", false, true],
      ["[target role]", "target role", false, false],
    ]);
    expect(slots[0]!.start).toBe("Cut load time by ".length);
  });

  it("ignores text that only looks bracketed", () => {
    for (const text of ["Built [1] thing", "Use [] here", "Array a[i]", "plain text", "[ X ]"]) {
      expect(hasPlaceholder(text)).toBe(false);
    }
    expect(hasPlaceholder(undefined)).toBe(false);
  });
});

describe("placeholderValueError", () => {
  const [pct, role] = findPlaceholders("by [X]% as [role]");
  it("number slots accept numbers only", () => {
    for (const ok of ["40", "2.5", "1,200", " 7 "]) expect(placeholderValueError(pct!, ok)).toBeNull();
    for (const bad of ["forty", "40%", "4o", "-3", "1e3", "12 users"]) expect(placeholderValueError(pct!, bad)).toBe("Numbers only");
    expect(placeholderValueError(pct!, "  ")).toBe("Fill this in");
  });
  it("text slots accept text, but no brackets", () => {
    expect(placeholderValueError(role!, "frontend developer")).toBeNull();
    expect(placeholderValueError(role!, "[Y]")).toBe("No square brackets");
    expect(placeholderValueError(role!, "x".repeat(61))).toMatch(/60/);
  });
});

describe("fillPlaceholders", () => {
  it("replaces each slot in order and keeps the %", () => {
    expect(fillPlaceholders("by [X]% for [N] users", ["40", "1,200"])).toBe("by 40% for 1,200 users");
  });
  it("leaves unfilled or invalid slots as they are", () => {
    expect(fillPlaceholders("by [X]% for [N] users", ["", "abc"])).toBe("by [X]% for [N] users");
  });
});

describe("removePlaceholderParts ('Accept without this part')", () => {
  const cases: [string, string | null][] = [
    // The fake analysis's own suggestions.
    ["Built a placement tracker for students across two seasons for [N] users.", "Built a placement tracker for students across two seasons."],
    ["Built a placement tracker for students, improving results by [X]%.", "Built a placement tracker for students."],
    ["B.Tech CSE student · open to [role] roles", "B.Tech CSE student"],
    // One clause: drop the phrase with its lead-in and unit.
    ["Cut load time by [X]% by caching API responses", "Cut load time by caching API responses"],
    ["Mentored [N] juniors in DSA", "Mentored in DSA"],
    ["Served over [N] users.", "Served."],
    // A middle clause.
    ["Built the API, cutting errors by [X]%, and wrote tests.", "Built the API, and wrote tests."],
    // The first clause.
    ["[N] downloads, built in Flutter", "built in Flutter"],
    // Several placeholders.
    ["Led a team; grew sign-ups by [X]%; saved [N] hours a week.", "Led a team."],
    // Nothing meaningful left.
    ["[X]%", null],
    ["Text without any", "Text without any"],
  ];
  it.each(cases)("%s", (input, expected) => {
    expect(removePlaceholderParts(input)).toBe(expected);
  });
});

describe("findResumePlaceholders (the safety net)", () => {
  it("finds none in a clean resume", () => {
    expect(findResumePlaceholders(base())).toEqual([]);
  });

  it("finds placeholders in bullets, summary, headline and skills, with their targets", () => {
    const r = base();
    r.experience[0]!.bullets[1] = "Reduced errors by [X]%";
    r.summary = "Student seeking [role] roles";
    r.personal.headline = "Open to [role]";
    r.skills[0]!.skills.push("[skill]");
    r.projects[0]!.description = "Used by [N] students";
    const found = findResumePlaceholders(r);
    expect(found).toEqual(
      expect.arrayContaining([
        { target: { section: "experience", itemId: "exp-1", field: "bullets", index: 1 }, token: "[X]%" },
        { target: { section: "summary", field: "summary" }, token: "[role]" },
        { target: { section: "personal", field: "headline" }, token: "[role]" },
        { target: { section: "skills", itemId: "sk-1", field: "skills", index: 4 }, token: "[skill]" },
        { target: { section: "projects", itemId: "proj-1", field: "description" }, token: "[N]" },
      ]),
    );
    expect(found).toHaveLength(5);
  });
});

describe("filled values are the student's own facts", () => {
  it("a filled-in number applies, and afterwards counts as resume text for never-invent", () => {
    const after = fillPlaceholders(`${BULLET_0.slice(0, -1)}, cutting errors by [X]%.`, ["37"]);
    expect(after).toContain("37%");
    // The student's text is applied as-is (no never-invent re-check of what the student typed).
    const applied = applyResumeEdits(base(), [
      {
        id: "e1",
        op: "replace",
        target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 },
        before: BULLET_0,
        after,
        reason: "Add a result",
      },
    ]);
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    // Later AI suggestions may reuse 37: it's in the resume now, not AI-invented.
    const later = checkNeverInvent(applied.resume, {
      op: "replace",
      target: { section: "summary", field: "summary" },
      before: applied.resume.summary ?? "",
      after: `${applied.resume.summary ?? ""} Cut errors by 37%.`,
      reason: "Mention the result",
    });
    expect(later).toEqual({ ok: true });
  });
});
