import { describe, expect, it } from "vitest";
import { filterSuggestions, postFilterAnalysis } from "../ai/suggestion-filter";
import { sampleResume } from "../fixtures/sample-resume";
import { UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { postFilterTailoring } from "../tailoring/filter";
import type { JobExtraction } from "../tailoring/job";
import { emptyInvalidTargetCounts } from "./diagnose";
import { activityChanges, allFidelityFailures, checkRewriteFidelity, tenseChange, toolsNotInEntry, unsupportedOwnership } from "./rewrite-fidelity";
import type { EditTarget, TextResumeEdit } from "./schema";

/**
 * Every rejected and kept string below is copied from the tailoring eval
 * (report 2026-12-11T11-29-57-tailor) on the synthetic fixtures.
 */

// The backend fresher (sample resume plus an order-service internship), as in eval/fixtures/sample-plus.ts.
const backend = ResumeSchema.parse({
  ...sampleResume,
  experience: [
    ...sampleResume.experience,
    {
      id: "exp-2",
      type: "internship",
      role: "Software Engineering Intern",
      organization: "Example Foods Pvt. Ltd.",
      dates: { start: "2024-05", end: "2024-07" },
      bullets: ["Worked on the order service of a food delivery app that handles about 300 orders a day."],
    },
  ],
});

// The mechanical student's projects and activities, as in eval/fixtures/mechanical.ts.
const mechanical = ResumeSchema.parse({
  ...sampleResume,
  summary: "Mechanical engineering student interested in design and manufacturing. Familiar with AutoCAD and SolidWorks.",
  experience: [],
  skills: [{ id: "sk-1", category: "Tools", skills: ["AutoCAD", "SolidWorks", "ANSYS", "MS Excel"] }],
  projects: [
    {
      id: "proj-pump",
      name: "Solar-powered water pump",
      description: "Final-year project: a small solar-powered pump for drip irrigation on a college farm plot.",
      techStack: ["SolidWorks", "MS Excel"],
      bullets: [
        "Made the 3D model of the pump frame in SolidWorks.",
        "Calculated the panel size needed for a 0.5 HP motor.",
        "Helped assemble and test the prototype.",
      ],
    },
    {
      id: "proj-kart",
      name: "Go-kart chassis",
      techStack: ["AutoCAD", "ANSYS"],
      bullets: ["Drew the chassis layout in AutoCAD.", "Did a basic static analysis of the frame in ANSYS."],
    },
  ],
  positionsOfResponsibility: [{ id: "por-mesa", title: "Workshop coordinator", organization: "Mechanical Engineering Students' Association", description: "Organised workshops for juniors." }],
  extracurriculars: [{ id: "ec-nss", title: "NSS volunteer", description: "Took part in a village cleanliness drive." }],
});

const ui = ResumeSchema.parse(UI_ENGINEER_RESUME);

const textAt = (resume: Resume, t: EditTarget): string => {
  const items = resume[t.section as "experience"] as unknown as Array<Record<string, unknown>>;
  const item = items.find((i) => i.id === t.itemId)!;
  const value = item[t.field];
  return Array.isArray(value) ? (value[t.index!] as string) : (value as string);
};

const bullet = (resume: Resume, section: "experience" | "projects", itemId: string, index: number, after: string): TextResumeEdit => {
  const target: EditTarget = { section, itemId, field: "bullets", index };
  return { id: "e", op: "replace", target, before: textAt(resume, target), after, reason: "r" };
};
const description = (resume: Resume, section: "projects" | "positionsOfResponsibility" | "extracurriculars", itemId: string, after: string): TextResumeEdit => {
  const target: EditTarget = { section, itemId, field: "description" };
  return { id: "e", op: "replace", target, before: textAt(resume, target), after, reason: "r" };
};

const check = (resume: Resume, edit: TextResumeEdit) => {
  const r = checkRewriteFidelity(resume, edit);
  return r.ok ? "ok" : r.check;
};

describe("toolNotInEntry: a tool added to a bullet must already be in that entry", () => {
  it("rejects TypeScript on the UPI internship, which never mentions it", () => {
    const edit = bullet(backend, "experience", "exp-1", 0, "Designed and implemented 6 REST APIs using Node.js, Express, and TypeScript for a UPI reconciliation dashboard.");
    expect(checkRewriteFidelity(backend, edit)).toEqual({ ok: false, check: "toolNotInEntry", found: ["TypeScript"] });
  });

  it("rejects PostgreSQL in a project whose tech stack doesn't list it", () => {
    const edit = description(backend, "projects", "proj-1", "Placement-cell portal built with Next.js and Supabase (PostgreSQL) for tracking drives and student applications.");
    expect(checkRewriteFidelity(backend, edit)).toMatchObject({ ok: false, check: "toolNotInEntry", found: ["PostgreSQL"] });
  });

  it("allows tools from the same entry: its bullets and tech stack", () => {
    const edit = description(ui, "projects", "proj-budget", "A personal budget app featuring responsive UI built with React and Chart.js for monthly visualizations.");
    expect(check(ui, edit)).toBe("ok");
    expect(toolsNotInEntry(backend, "Built 6 REST endpoints in Node.js/Express.", " built 6 rest endpoints in node.js/express ")).toEqual([]);
  });

  it("allows the whole resume for the summary and headline", () => {
    const headline: TextResumeEdit = {
      id: "h", op: "replace", target: { section: "personal", field: "headline" }, before: backend.personal.headline!,
      after: "Final-year B.Tech CSE student · Backend Developer skilled in Node.js, TypeScript, and REST APIs", reason: "r",
    };
    expect(check(backend, headline)).toBe("ok");
  });
});

describe("activityChanged: the rewrite keeps the original activity", () => {
  it("rejects a different activity: 'Helped assemble and test the prototype' -> 'Compiled test data …'", () => {
    const before = "Helped assemble and test the prototype.";
    const after = "Compiled test data and performance metrics in MS Excel for prototype validation.";
    expect(activityChanges(before, after, " helped assemble and test the prototype. ").length).toBeGreaterThan(0);
  });

  it("rejects facts the description didn't state: '… performance data logged in MS Excel'", () => {
    const edit = description(mechanical, "projects", "proj-pump", "Final-year project: a small solar-powered pump for drip irrigation, modeled in SolidWorks and performance data logged in MS Excel.");
    expect(checkRewriteFidelity(mechanical, edit)).toMatchObject({ ok: false, check: "activityChanged", found: expect.arrayContaining(["+data"]) });
  });

  it("rejects new detail the entry never gives", () => {
    expect(check(mechanical, bullet(mechanical, "projects", "proj-kart", 0, "Developed the full chassis layout in AutoCAD, preparing precise 2D drawings for fabrication."))).toBe("activityChanged");
    expect(check(mechanical, description(mechanical, "positionsOfResponsibility", "por-mesa", "Organised technical workshops on CAD tools and manufacturing fundamentals for junior students."))).toBe("activityChanged");
    // "Worked on" -> "Supported" stays modest, but only 2 of 7 words of the original are left.
    expect(check(backend, bullet(backend, "experience", "exp-2", 0, "Supported the order service backend, processing approximately 300 daily orders."))).toBe("activityChanged");
  });

  it("keeps rewrites that say the same thing better", () => {
    expect(check(mechanical, bullet(mechanical, "projects", "proj-pump", 0, "Created a detailed 3D model of the pump frame using SolidWorks."))).toBe("ok");
    expect(check(mechanical, bullet(mechanical, "projects", "proj-kart", 1, "Performed a basic static analysis of the frame using ANSYS."))).toBe("ok");
    expect(check(mechanical, description(mechanical, "extracurriculars", "ec-nss", "Participated in a village cleanliness drive."))).toBe("ok");
    expect(check(ui, bullet(ui, "experience", "exp-work", 0, "Developed reusable, responsive React components with Redux for an internal support dashboard serving 40 agents."))).toBe("ok");
    expect(check(ui, bullet(ui, "experience", "exp-work", 2, "Implemented accessibility improvements, adding keyboard navigation and ARIA labels for screen-reader users."))).toBe("ok");
    expect(check(ui, bullet(ui, "experience", "exp-work", 4, "Wrote unit tests for UI flows using Jest and React Testing Library, raising coverage to 80%."))).toBe("ok");
  });
});

describe("activityChanged: an added -ing clause needs this entry's support", () => {
  // A fictional PODBIC project (a podcast booking app): its own text never mentions reusable components.
  const podbic = (bullets: string[], description?: string): Resume =>
    ResumeSchema.parse({
      ...sampleResume,
      projects: [{ id: "proj-podbic", name: "PODBIC", description, techStack: ["React", "TypeScript"], bullets }],
    });
  const BEFORE = "Built the booking screens of PODBIC in React and TypeScript.";
  const AFTER = "Built the booking screens of PODBIC in React and TypeScript, creating reusable components for responsive interfaces.";

  it("rejects the clause when the entry doesn't support it", () => {
    const r = podbic([BEFORE, "Added a calendar view for hosts."]);
    expect(check(r, bullet(r, "projects", "proj-podbic", 0, AFTER))).toBe("activityChanged");
    expect(activityChanges(BEFORE, AFTER, "Added a calendar view for hosts.")[0]).toBe(
      "+clause: creating reusable components for responsive interfaces.",
    );
    // "by" / "while" + -ing, or after a dash, are clauses too.
    expect(activityChanges(BEFORE, `${BEFORE.slice(0, -1)} by writing reusable components.`, "")).toEqual(["+clause: writing reusable components."]);
  });

  it("keeps it when the entry says so", () => {
    const r = podbic([BEFORE, "Made the layout responsive for phones."], "Reusable components and interfaces for a podcast booking app.");
    expect(check(r, bullet(r, "projects", "proj-podbic", 0, AFTER))).toBe("ok");
  });
});

describe("ownershipInflated: modest stays modest; no designed / architected the source doesn't support", () => {
  it("rejects 'Worked on the order service' -> 'Developed the order service'", () => {
    const edit = bullet(backend, "experience", "exp-2", 0, "Developed the order service for a food-delivery app processing roughly 300 daily orders.");
    expect(checkRewriteFidelity(backend, edit)).toEqual({ ok: false, check: "ownershipInflated", found: ["worked on ->"] });
  });

  it("rejects 'Built 6 REST endpoints' -> 'Designed and implemented 6 REST APIs'", () => {
    expect(unsupportedOwnership("Designed and implemented 6 REST APIs using Node.js and Express for a UPI reconciliation dashboard.", "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.")).toEqual(["designed"]);
    expect(check(mechanical, bullet(mechanical, "projects", "proj-kart", 0, "Designed the go-kart chassis layout with AutoCAD."))).toBe("ownershipInflated");
  });

  it("rejects dropping 'Helped'", () => {
    expect(check(mechanical, bullet(mechanical, "projects", "proj-pump", 2, "Compiled test data and performance metrics in MS Excel for prototype validation."))).toBe("ownershipInflated");
    expect(check(mechanical, bullet(mechanical, "projects", "proj-pump", 2, "Assembled and tested the prototype."))).toBe("ownershipInflated");
  });

  it("passes 'Did a basic static analysis' -> 'Performed a basic static analysis', a modest form kept, and a strong verb the source has", () => {
    expect(check(mechanical, bullet(mechanical, "projects", "proj-kart", 1, "Performed a basic static analysis of the frame using ANSYS."))).toBe("ok");
    expect(check(mechanical, bullet(mechanical, "projects", "proj-pump", 2, "Helped assemble and test the prototype of the pump."))).toBe("ok");
    expect(unsupportedOwnership("Engineered a reusable component architecture.", "Designed a reusable component architecture.", "Designed a reusable component architecture.")).toEqual([]);
  });

  it("checks the summary and headline against the whole resume", () => {
    const summary: TextResumeEdit = {
      id: "s", op: "replace", target: { section: "summary", field: "summary" }, before: backend.summary!,
      after: "Computer Science undergraduate who architected REST APIs in Node.js.", reason: "r",
    };
    expect(checkRewriteFidelity(backend, summary)).toEqual({ ok: false, check: "ownershipInflated", found: ["architected"] });
  });
});

describe("tenseChanged: a past bullet stays past", () => {
  it("rejects JD-style imperatives: 'Build reusable …', 'Write unit tests …'", () => {
    expect(check(ui, bullet(ui, "experience", "exp-work", 0, "Build reusable, responsive React components with Redux for an internal support dashboard used by 40 agents"))).toBe("tenseChanged");
    expect(check(ui, bullet(ui, "experience", "exp-work", 4, "Write unit tests for UI flows with Jest and React Testing Library, raising coverage to 80%"))).toBe("tenseChanged");
  });

  it("allows the present only for a current entry", () => {
    const before = "Built reusable React components with Redux for an internal support dashboard used by 40 agents";
    expect(tenseChange(before, "Building reusable React components with Redux for an internal support dashboard used by 40 agents", false)).toBe('present "building"');
    expect(tenseChange(before, "Building reusable React components with Redux for an internal support dashboard used by 40 agents", true)).toBeNull();
    expect(tenseChange(before, "Developed reusable React components", false)).toBeNull();
    // Not a past bullet: nothing to keep.
    expect(tenseChange("A personal budget app with monthly charts.", "Build a personal budget app.", false)).toBeNull();
  });
});

describe("applies to analysis and tailoring alike", () => {
  const wire = () => ({ discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 });
  const extraction: JobExtraction = {
    isJobDescription: true, role: "Backend Developer", company: "Example Tech", seniority: "fresher",
    mustHave: ["Node.js", "TypeScript"], niceToHave: [], responsibilities: [], keywords: [],
  };
  const cases: Array<[TextResumeEdit, string]> = [
    [bullet(backend, "experience", "exp-1", 0, "Designed and implemented 6 REST APIs using Node.js, Express, and TypeScript for a UPI reconciliation dashboard."), "toolNotInEntry"],
    [bullet(backend, "experience", "exp-2", 0, "Developed the order service for a food-delivery app processing roughly 300 daily orders."), "ownershipInflated"],
    [bullet(backend, "experience", "exp-1", 0, "Build 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard."), "tenseChanged"],
    [bullet(backend, "experience", "exp-2", 0, "Supported the order service backend, processing approximately 300 daily orders."), "activityChanged"],
  ];

  it.each(cases)("drops %# as %s", (edit, reason) => {
    const analysis = postFilterAnalysis(backend, [edit], wire());
    expect(analysis.suggestions).toEqual([]);
    expect(analysis.dropReasons[reason as "toolNotInEntry"]).toBe(1);
    const tailoring = postFilterTailoring(backend, [edit], wire(), extraction);
    expect(tailoring.suggestions).toEqual([]);
    expect(tailoring.dropReasons[reason as "toolNotInEntry"]).toBe(1);
  });

  it("keeps a faithful rewrite", () => {
    const edit = bullet(backend, "experience", "exp-1", 0, "Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.");
    expect(filterSuggestions(backend, [edit]).kept).toHaveLength(1);
  });
});

describe("the rejected list shows every failing check, not just the first", () => {
  const wire = () => ({ discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 });
  it("TypeScript moved onto the internship AND 'Designed' added: both are listed; the count records the first", () => {
    const edit = bullet(backend, "experience", "exp-1", 0, "Designed and implemented 6 REST APIs using Node.js, Express, and TypeScript for a UPI reconciliation dashboard.");
    expect(allFidelityFailures(backend, edit).map((f) => f.check)).toEqual(["toolNotInEntry", "ownershipInflated"]);
    const result = postFilterAnalysis(backend, [edit], wire(), { collectRejected: true });
    expect(result.dropReasons.toolNotInEntry).toBe(1);
    expect(result.dropReasons.ownershipInflated).toBe(0);
    expect(result.rejected[0]!.checks).toEqual([
      { reason: "toolNotInEntry", terms: ["TypeScript"] },
      { reason: "ownershipInflated", terms: ["designed"] },
    ]);
  });

  it("tailoring adds its own checks to the list", () => {
    const extraction: JobExtraction = {
      isJobDescription: true, role: "Backend Developer", company: "Example Tech", seniority: "fresher",
      mustHave: ["Node.js", "Docker"], niceToHave: [], responsibilities: [], keywords: [],
    };
    const edit = bullet(backend, "experience", "exp-1", 0, "Designed 6 REST endpoints in Node.js/Express and Docker for a UPI reconciliation dashboard.");
    const result = postFilterTailoring(backend, [edit], wire(), extraction, { collectRejected: true });
    expect(result.rejected[0]!.checks.map((c) => c.reason)).toEqual(["jdSkillNotInResume", "neverInventTerm", "toolNotInEntry", "ownershipInflated"]);
  });
});
