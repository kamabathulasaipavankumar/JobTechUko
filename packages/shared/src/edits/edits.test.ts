import { describe, expect, it } from "vitest";
import { filterSuggestions } from "../ai/suggestion-filter";
import { sampleResume } from "../fixtures/sample-resume";
import { UI_ENGINEER_RESUME } from "../fixtures/ui-engineer-job";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { applyResumeEdits, editStatus, invertEdit, textAt } from "./apply";
import { diffSide, diffWords } from "./diff";
import { hashResumeContent } from "./fingerprint";
import { diagnoseEdit, resolveEditItem } from "./diagnose";
import { checkNeverDrop, protectedTerms } from "./never-drop";
import { checkNeverInvent, inventedFindings, inventedTerms, resumeCorpus } from "./never-invent";
import { checkUnverifiedClaims } from "./unverified-claims";
import { cutUnverifiedOutcomes, joinNumberUnits, trimUnverifiedOutcome } from "./unverified-outcomes";
import { isAddedItem, isBadRewrite } from "./rewrite-rules";
import { ResumeEditSchema, type TextResumeEdit as ResumeEdit } from "./schema";
import { targetFallbacks, targetKey } from "./target-key";

const base = (): Resume => ResumeSchema.parse(sampleResume);
const BULLET_0 = "Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.";

const replaceBullet = (after: string, before = BULLET_0, index = 0): ResumeEdit => ({
  id: "e1",
  op: "replace",
  target: { section: "experience", itemId: "exp-1", field: "bullets", index },
  before,
  after,
  reason: "Stronger verb",
});

describe("applyResumeEdits: targeting by id + field + position + expected text", () => {
  it("replaces a list element and keeps the document valid", () => {
    const r = applyResumeEdits(base(), [replaceBullet("Developed 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.")]);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.resume.experience[0]!.bullets[0]).toMatch(/^Developed 6 REST/);
  });

  it("finds the element by its text when the position moved (reordered bullets)", () => {
    const resume = base();
    resume.experience[0]!.bullets.reverse();
    const r = applyResumeEdits(resume, [replaceBullet("Developed 6 REST endpoints.", BULLET_0, 0)]);
    expect(r.ok && r.resume.experience[0]!.bullets[1]).toBe("Developed 6 REST endpoints.");
  });

  it("refuses when the expected text no longer matches (stale) and changes nothing", () => {
    const resume = base();
    resume.experience[0]!.bullets[0] = "Built REST endpoints for payments.";
    const edit = replaceBullet("Developed 6 REST endpoints.");
    const r = applyResumeEdits(resume, [edit]);
    expect(r).toEqual({ ok: false, failures: [{ id: "e1", reason: "stale" }] });
    expect(editStatus(resume, edit)).toBe("stale");
  });

  it("is all-or-nothing across several edits", () => {
    const good = replaceBullet("Developed 6 REST endpoints.");
    const bad: ResumeEdit = { ...replaceBullet("x"), id: "e2", target: { section: "experience", itemId: "nope", field: "bullets", index: 0 } };
    const r = applyResumeEdits(base(), [good, bad]);
    expect(r).toEqual({ ok: false, failures: [{ id: "e2", reason: "not_found" }] });
  });

  it("only touches allow-listed fields (never names, roles, organizations or dates)", () => {
    const sneaky = { id: "x", op: "replace", target: { section: "experience", itemId: "exp-1", field: "organization" }, before: "Example Fintech Pvt. Ltd.", after: "Google", reason: "r" } as unknown as ResumeEdit;
    expect(applyResumeEdits(base(), [sneaky])).toEqual({ ok: false, failures: [{ id: "x", reason: "not_editable" }] });
    const techRewrite: ResumeEdit = { id: "t", op: "replace", target: { section: "projects", itemId: "proj-1", field: "techStack", index: 0 }, before: "Next.js", after: "React", reason: "r" };
    expect(applyResumeEdits(base(), [techRewrite])).toMatchObject({ ok: false, failures: [{ reason: "not_editable" }] });
  });

  it("replaces single-value text (headline, summary), add and remove list items", () => {
    const resume = base();
    const headline: ResumeEdit = { id: "h", op: "replace", target: { section: "personal", field: "headline" }, before: resume.personal.headline!, after: "Final-year B.Tech CSE student · Backend developer", reason: "r" };
    const add: ResumeEdit = { id: "a", op: "add", target: { section: "skills", itemId: "sk-1", field: "skills" }, after: "PostgreSQL", reason: "r" };
    const remove: ResumeEdit = { id: "d", op: "remove", target: { section: "projects", itemId: "proj-1", field: "bullets", index: 0 }, before: "Used by 400+ students across two batches.", reason: "r" };
    const r = applyResumeEdits(resume, [headline, add, remove]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resume.personal.headline).toBe("Final-year B.Tech CSE student · Backend developer");
    expect(r.resume.skills[0]!.skills).toContain("PostgreSQL");
    expect(r.resume.projects[0]!.bullets).toEqual([]);
    expect([headline, add, remove].map((e) => editStatus(r.resume, e))).toEqual(["applied", "applied", "applied"]);
  });

  it("an edit followed by its inverse restores the original (Undo)", () => {
    const original = base();
    const edits: ResumeEdit[] = [
      replaceBullet("Developed 6 REST endpoints in Node.js/Express."),
      { id: "a", op: "add", target: { section: "skills", itemId: "sk-1", field: "skills", index: 1 }, after: "PostgreSQL", reason: "r" },
      { id: "d", op: "remove", target: { section: "projects", itemId: "proj-1", field: "bullets", index: 0 }, before: "Used by 400+ students across two batches.", reason: "r" },
    ];
    const applied = applyResumeEdits(original, edits);
    if (!applied.ok) throw new Error("apply failed");
    const undone = applyResumeEdits(applied.resume, edits.map(invertEdit).reverse());
    expect(undone.ok && undone.resume).toEqual(original);
  });

  it("validates the result: an over-long bullet is rejected as invalid", () => {
    const r = applyResumeEdits(base(), [replaceBullet("x".repeat(301))]);
    expect(r).toMatchObject({ ok: false, failures: [{ reason: "invalid" }] });
  });

  it("textAt reads the current text, using the expected text when the position moved", () => {
    const resume = base();
    expect(textAt(resume, { section: "summary", field: "summary" })).toBe(resume.summary);
    resume.experience[0]!.bullets.reverse();
    expect(textAt(resume, { section: "experience", itemId: "exp-1", field: "bullets", index: 0 }, BULLET_0)).toBe(BULLET_0);
  });

  it("the edit schema rejects unknown sections and missing reasons", () => {
    expect(ResumeEditSchema.safeParse({ ...replaceBullet("x"), target: { section: "contact", field: "email" } }).success).toBe(false);
    expect(ResumeEditSchema.safeParse({ ...replaceBullet("x"), reason: "" }).success).toBe(false);
  });
});

describe("never-invent validator", () => {
  const resume = base();
  const check = (after: string, edit: Partial<ResumeEdit> = {}) =>
    checkNeverInvent(resume, { ...replaceBullet(after), ...edit } as ResumeEdit);

  it("allows rephrasing with words and facts already in the resume", () => {
    expect(check("Developed 6 REST endpoints in Node.js/Express powering a UPI reconciliation dashboard.")).toEqual({ ok: true });
    expect(check("Designed and built REST APIs for a reconciliation dashboard used by the finance team.")).toEqual({ ok: true });
  });

  it("allows placeholders where a number would help", () => {
    expect(check("Cut report load time by [X]% for [N] daily users by adding PostgreSQL indexes.")).toEqual({ ok: true });
  });

  it("rejects new numbers, metrics and dates", () => {
    expect(check("Built 17 REST endpoints in Node.js.")).toMatchObject({ ok: false, found: ["17"] });
    expect(check("Cut query time by 40% using PostgreSQL indexes.")).toMatchObject({ ok: false, found: ["40"] });
    expect(check("Built REST endpoints in 2023.")).toMatchObject({ ok: false, found: ["2023"] });
  });

  it("rejects new organizations, degrees and skills", () => {
    expect(check("Built REST endpoints at Google for a UPI dashboard.")).toMatchObject({ ok: false });
    expect(check("Built REST endpoints using docker and kubernetes.")).toMatchObject({ ok: false, found: expect.arrayContaining(["docker", "kubernetes"]) });
    expect(check("Applied MBA coursework to dashboard design.")).toMatchObject({ ok: false });
    expect(check("Built REST endpoints with GraphQL and C++.")).toMatchObject({ ok: false, found: expect.arrayContaining(["GraphQL", "C++"]) });
  });

  it("skill additions must already be mentioned somewhere in the resume", () => {
    const addSkill = (after: string) =>
      checkNeverInvent(resume, { id: "s", op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after, reason: "r" });
    expect(addSkill("Supabase")).toEqual({ ok: true }); // in a project's tech stack
    expect(addSkill("Docker")).toMatchObject({ ok: false });
  });

  it("reports which sub-check fired, each word once (shape rules first, then the lexicon)", () => {
    const corpus = resumeCorpus(resume);
    expect(inventedFindings("Built 17 endpoints at Google with docker, GraphQL and AWS for Zeta Labs.", corpus)).toEqual([
      { value: "17", check: "number" },
      { value: "Google", check: "properNoun" }, // not counted again as a fact term
      { value: "GraphQL", check: "properNoun" },
      { value: "AWS", check: "acronym" },
      { value: "Zeta", check: "properNoun" },
      { value: "Labs", check: "properNoun" },
      { value: "docker", check: "factTerm" }, // only the lexicon catches lowercase terms
    ]);
    expect(inventedFindings("Wrote tests with Vue.js.", corpus)).toEqual([{ value: "Vue.js", check: "techShape" }]);
    expect(check("Built 17 REST endpoints in Node.js at Google.")).toMatchObject({ ok: false, reason: "number", checks: ["number", "properNoun"] });
    const addSkill = checkNeverInvent(resume, { id: "s", op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after: "Docker", reason: "r" });
    expect(addSkill).toMatchObject({ ok: false, reason: "term", checks: ["factTerm", "skillNotInResume"] });
  });

  it("the term list alone catches a lowercase tool the resume doesn't mention (factTerm)", () => {
    expect(resumeCorpus(resume)).not.toContain("docker");
    expect(check("Packaged the REST endpoints with docker for the UPI reconciliation dashboard.")).toEqual({
      ok: false,
      reason: "term",
      found: ["docker"],
      checks: ["factTerm"],
    });
  });

  it("removals never invent anything", () => {
    expect(checkNeverInvent(resume, { id: "d", op: "remove", target: { section: "projects", itemId: "proj-1", field: "bullets", index: 0 }, before: "Used by 400+ students across two batches.", reason: "r" })).toEqual({ ok: true });
  });

  it("the corpus covers every string in the resume", () => {
    const corpus = resumeCorpus(resume);
    expect(corpus).toContain("example fintech pvt. ltd.");
    expect(corpus).toContain("8.6");
    expect(inventedTerms("Led the Coding Club as Technical Lead.", corpus)).toEqual([]);
  });
});

describe("never-drop validator", () => {
  // Synthetic bullets modelled on two real cases where a "better" rewrite lost
  // the student's specific skills (no real person's resume data).
  const AFORV = "Built responsive web pages with JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap.";
  const NINESTARS = "Designed a reusable, scalable component architecture in React for the document workflow dashboard.";
  const withCases = (): Resume =>
    ResumeSchema.parse({
      ...sampleResume,
      experience: [
        { id: "aforv", type: "internship", role: "Frontend Developer Intern", organization: "AFORV", bullets: [AFORV, "Fixed layout bugs reported by users."] },
        { id: "ninestars", type: "full_time", role: "Software Engineer", organization: "Ninestars", bullets: [NINESTARS] },
      ],
    });
  const bullet = (itemId: string, before: string, after: string, index = 0): ResumeEdit => ({
    id: "e1",
    op: "replace",
    target: { section: "experience", itemId, field: "bullets", index },
    before,
    after,
    reason: "Clearer",
  });

  it("AFORV: replacing five named technologies with a vague phrase is rejected", () => {
    const edit = bullet("aforv", AFORV, "Built responsive web pages with modern UI frameworks.");
    const result = checkNeverDrop(withCases(), edit);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.dropped).toEqual(
        expect.arrayContaining(["javascript", "html5", "css3", "tailwind css", "material ui", "bootstrap"]),
      );
    }
    // Losing only one of them is rejected too.
    const one = bullet("aforv", AFORV, "Built responsive web pages with JavaScript, HTML5/CSS3, Tailwind CSS and Material UI.");
    expect(checkNeverDrop(withCases(), one)).toEqual({ ok: false, dropped: ["bootstrap"] });
  });

  it("Ninestars: dropping \"reusable, scalable component architecture\" is rejected", () => {
    const edit = bullet("ninestars", NINESTARS, "Designed React components for the document workflow dashboard.");
    const result = checkNeverDrop(withCases(), edit);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.dropped).toEqual(expect.arrayContaining(["reusable", "scalable", "component architecture"]));
  });

  it("rewrites that keep every term pass (both cases; also never-invent)", () => {
    const resume = withCases();
    const good = [
      bullet("aforv", AFORV, "Delivered responsive, mobile-friendly web pages using JavaScript, HTML5/CSS3, Tailwind CSS, Material UI and Bootstrap, cutting load time by [X]%."),
      bullet("aforv", AFORV, "Developed responsive pages with HTML5 and CSS3, JavaScript, Tailwind CSS, Material UI and Bootstrap."),
      bullet("ninestars", NINESTARS, "Engineered a reusable, scalable component architecture in React, speeding up the document workflow dashboard by [X]%."),
    ];
    for (const edit of good) {
      expect(checkNeverDrop(resume, edit), edit.after ?? "").toEqual({ ok: true });
      expect(checkNeverInvent(resume, edit), edit.after ?? "").toEqual({ ok: true });
    }
  });

  it("a term may move to another part of the same entry, but not out of it", () => {
    const resume = withCases();
    const moved: ResumeEdit = {
      id: "e1",
      op: "replace",
      target: { section: "experience", itemId: "aforv", field: "bullets", index: 1 },
      before: "Fixed layout bugs reported by users.",
      after: "Fixed layout bugs that users reported.",
      reason: "r",
    };
    expect(checkNeverDrop(resume, moved)).toEqual({ ok: true });
    // Removing the AFORV bullet loses its technologies: nothing else in the entry names them.
    const removed: ResumeEdit = { id: "e2", op: "remove", target: { section: "experience", itemId: "aforv", field: "bullets", index: 0 }, before: AFORV, reason: "r" };
    expect(checkNeverDrop(resume, removed).ok).toBe(false);
  });

  it("numbers and organizations must survive; placeholders and additions are free", () => {
    const resume = base();
    expect(checkNeverDrop(resume, replaceBullet("Built REST endpoints in Node.js/Express for a UPI reconciliation dashboard."))).toEqual({
      ok: false,
      dropped: ["6"],
    });
    expect(checkNeverDrop(resume, replaceBullet("Built 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, saving [X] hours a week.")))
      .toEqual({ ok: true });
    expect(protectedTerms("Led the Coding Club at PSG College of Technology", resume).terms).toEqual(
      expect.arrayContaining(["psg college of technology", "coding", "club"]),
    );
    const add: ResumeEdit = { id: "e3", op: "add", target: { section: "experience", itemId: "exp-1", field: "bullets" }, after: "Wrote unit tests.", reason: "r" };
    expect(checkNeverDrop(resume, add)).toEqual({ ok: true });
  });
});

describe("diagnoseEdit: why a proposal's target is invalid (counts for tuning)", () => {
  const e = (over: Partial<ResumeEdit> & { target: ResumeEdit["target"] }): ResumeEdit =>
    ({ id: "x", op: "replace", before: BULLET_0, after: "Shipped 6 REST endpoints in Node.js/Express.", reason: "r", ...over }) as ResumeEdit;

  it("a valid proposal has no problem", () => {
    expect(diagnoseEdit(base(), replaceBullet("Shipped 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard."))).toBeNull();
  });

  it("names each kind of invalid target", () => {
    const r = base();
    const cases: Array<[ResumeEdit, string]> = [
      [e({ target: { section: "certifications" as never, itemId: "cert-1", field: "name" } }), "sectionNotEditable"],
      [e({ target: { section: "experience", itemId: "exp-1", field: "role" } }), "fieldNotEditable"],
      [e({ op: "remove", target: { section: "personal", field: "headline" }, before: "x" } as never), "fieldNotEditable"],
      [e({ target: { section: "experience", itemId: "no-such", field: "bullets", index: 0 } }), "itemNotFound"],
      [e({ target: { section: "experience", field: "bullets", index: 0 } }), "itemNotFound"],
      [e({ target: { section: "personal", itemId: "p1", field: "headline" } }), "itemNotFound"],
      [e({ target: { section: "experience", itemId: "exp-1", field: "bullets", index: 9 }, before: "Text that isn't there." }), "indexOutOfRange"],
      [e({ target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 }, before: "Built six endpoints." }), "beforeMismatch"],
      [e({ target: { section: "personal", field: "headline" }, before: "Some other headline" }), "beforeMismatch"],
      [e({ op: "add", target: { section: "skills", itemId: "sk-1", field: "skills" }, after: "Java", before: undefined } as never), "alreadyApplied"],
      [e({ target: { section: "experience", itemId: "exp-1", field: "bullets", index: 0 }, after: "x".repeat(400) }), "invalidResult"],
    ];
    for (const [edit, reason] of cases) expect(diagnoseEdit(r, edit), JSON.stringify(edit.target)).toBe(reason);
  });

  it("the text found at another position still counts as valid (the list was reordered)", () => {
    expect(diagnoseEdit(base(), replaceBullet("Shipped 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard.", BULLET_0, 5))).toBeNull();
  });
});

describe("resolveEditItem: repairs a wrong item id only when the text proves it", () => {
  const bullet = (itemId: string | undefined, before: string, index = 0): ResumeEdit => ({
    id: "x",
    op: "replace",
    target: { section: "experience", ...(itemId ? { itemId } : {}), field: "bullets", index },
    before,
    after: "Shipped it.",
    reason: "r",
  });

  it("an unknown or missing id is resolved when exactly one item holds the expected text (with its position)", () => {
    const r = base();
    const second = r.experience[0]!.bullets[1]!;
    for (const id of ["exp-9", undefined]) {
      const fixed = resolveEditItem(r, bullet(id, second, 0));
      expect(fixed.target).toEqual({ section: "experience", itemId: "exp-1", field: "bullets", index: 1 });
      expect(diagnoseEdit(r, fixed)).toBeNull();
    }
  });

  it("leaves it alone when the id exists, the text matches nothing, or it matches several items", () => {
    const r = base();
    const ok = bullet("exp-1", BULLET_0);
    expect(resolveEditItem(r, ok)).toBe(ok);
    const nowhere = bullet("exp-9", "Text that isn't in the resume.");
    expect(resolveEditItem(r, nowhere)).toBe(nowhere);
    const twice = ResumeSchema.parse({
      ...sampleResume,
      experience: [
        { ...sampleResume.experience[0], id: "a", bullets: ["Same bullet here."] },
        { ...sampleResume.experience[0], id: "b", bullets: ["Same bullet here."] },
      ],
    });
    const ambiguous = bullet("zzz", "Same bullet here.");
    expect(resolveEditItem(twice, ambiguous)).toBe(ambiguous);
  });

  it("drops an item id on Basics and the summary (they have no items)", () => {
    const r = base();
    const headline: ResumeEdit = { id: "h", op: "replace", target: { section: "personal", itemId: "p1", field: "headline" }, before: r.personal.headline ?? "", after: "New headline", reason: "r" };
    expect(diagnoseEdit(r, headline)).toBe("itemNotFound");
    const fixed = resolveEditItem(r, headline);
    expect(fixed.target).toEqual({ section: "personal", field: "headline" });
    expect(diagnoseEdit(r, fixed)).toBeNull();
  });
});

describe("diffWords", () => {
  it("treats a word that only gained punctuation as unchanged", () => {
    const before = "across two seasons";
    const after = "across two seasons, improving results by [X]%.";
    const d = diffWords(before, after);
    expect(d.filter((s) => s.type === "removed")).toEqual([]);
    expect(diffSide(d, "before")).toBe(before);
    expect(diffSide(d, "after")).toBe(after);
    expect(d.at(-1)).toEqual({ type: "added", text: "improving results by [X]%." });
  });

  it("marks removed and added words, and each side rebuilds exactly", () => {
    const before = "Built 6 REST endpoints in Node.js.";
    const after = "Developed 6 REST endpoints in Node.js for payments.";
    const d = diffWords(before, after);
    expect(diffSide(d, "before")).toBe(before);
    expect(diffSide(d, "after")).toBe(after);
    expect(d.some((s) => s.type === "removed" && s.text.includes("Built"))).toBe(true);
    expect(d.some((s) => s.type === "added" && s.text.includes("Developed"))).toBe(true);
  });
});

describe("hashResumeContent", () => {
  it("ignores meta (template) but changes with content", () => {
    const a = base();
    const b = { ...a, meta: { ...a.meta, templateId: "modern" as const } };
    const c = { ...a, summary: `${a.summary} More.` };
    expect(hashResumeContent(a)).toBe(hashResumeContent(b));
    expect(hashResumeContent(a)).not.toBe(hashResumeContent(c));
    expect(hashResumeContent(a)).toMatch(/^[0-9a-f]{14}$/);
  });
});

describe("targetKey / targetFallbacks (preview data-target)", () => {
  it("builds one key per place, skipping the item for single-value sections", () => {
    expect(targetKey({ section: "projects" })).toBe("projects");
    expect(targetKey({ section: "projects", itemId: "p1" })).toBe("projects:p1");
    expect(targetKey({ section: "projects", itemId: "p1", field: "bullets" })).toBe("projects:p1:bullets");
    expect(targetKey({ section: "projects", itemId: "p1", field: "bullets", index: 0 })).toBe("projects:p1:bullets:0");
    expect(targetKey({ section: "personal", field: "headline" })).toBe("personal::headline");
  });

  it("falls back from the exact place to the field, the item and the section", () => {
    expect(targetFallbacks({ section: "experience", itemId: "e1", field: "bullets", index: 2 })).toEqual([
      "experience:e1:bullets:2",
      "experience:e1:bullets",
      "experience:e1",
      "experience",
    ]);
    expect(targetFallbacks({ section: "personal", field: "phone" })).toEqual(["personal::phone", "personal"]);
    expect(targetFallbacks({ section: "skills" })).toEqual(["skills"]);
  });
});

describe("no unverifiable praise (PRAISE_TERMS)", () => {
  const resume = base();
  const check = (after: string, op: "replace" | "remove" = "replace") =>
    checkUnverifiedClaims(resume, { ...replaceBullet(after), op } as ResumeEdit);

  it("drops praise the resume doesn't state, in any hyphenation or case", () => {
    expect(check("Demonstrated proven ability to build REST endpoints in Node.js/Express.")).toEqual({ ok: false, found: ["proven"] });
    expect(check("Expert in Node.js/Express; built 6 REST endpoints for a high traffic UPI dashboard.")).toEqual({
      ok: false,
      found: ["expert", "high-traffic"],
    });
    expect(check("Built large scale, industry-leading REST endpoints with extensive experience in Node.js.")).toMatchObject({
      ok: false,
      found: expect.arrayContaining(["large-scale", "industry-leading", "extensive experience"]),
    });
    expect(check("Significantly cut report load time for the finance team.")).toEqual({ ok: false, found: ["significantly"] });
  });

  it("allows plain wording, placeholders and praise the resume already uses", () => {
    expect(check("Built 6 REST endpoints in Node.js/Express, handling about [N] orders a day.")).toEqual({ ok: true });
    expect(check("Built 6 REST endpoints in Node.js/Express for an experienced finance team.")).toEqual({ ok: true }); // not "expert"
    const withClaim = ResumeSchema.parse({ ...sampleResume, summary: "Large-scale data pipelines are my focus." });
    expect(checkUnverifiedClaims(withClaim, replaceBullet("Built REST endpoints for large scale data pipelines."))).toEqual({ ok: true });
    expect(check("", "remove")).toEqual({ ok: true });
  });
});

describe("no unverified outcomes (trailing outcome clauses)", () => {
  const resume = ResumeSchema.parse({
    ...sampleResume,
    experience: [
      ...sampleResume.experience,
      {
        id: "exp-2",
        type: "internship",
        role: "Software Developer Intern",
        organization: "Example Foods Pvt. Ltd.",
        bullets: ["Worked on the order service of a food delivery app that handles about 300 orders a day."],
      },
    ],
  });
  const replaceIn = (itemId: string, section: "experience" | "projects", before: string, after: string): ResumeEdit => ({
    id: "o",
    op: "replace",
    target: { section, itemId, field: "bullets", index: 0 },
    before,
    after,
    reason: "r",
  });
  const trim = (edit: ResumeEdit) => trimUnverifiedOutcome(resume, edit);

  it("cuts the four outcome clauses seen in the v7 evals and keeps the rest", () => {
    expect(
      trim(replaceIn("exp-1", "experience", BULLET_0, "Designed and implemented 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard, enabling real‑time transaction matching.")),
    ).toMatchObject({ status: "cut", edit: { after: "Designed and implemented 6 REST endpoints in Node.js/Express for a UPI reconciliation dashboard." } });
    const QUERY = "Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes.";
    expect(
      trim(replaceIn("exp-1", "experience", QUERY, "Reduced report query latency from 4s to 300ms by adding targeted PostgreSQL indexes, improving dashboard responsiveness.")),
    ).toMatchObject({ status: "cut", edit: { after: "Reduced report query latency from 4s to 300ms by adding targeted PostgreSQL indexes." } });
    const ORDERS = resume.experience[1]!.bullets[0]!;
    expect(
      trim(replaceIn("exp-2", "experience", ORDERS, "Contributed to the order service of a food delivery app processing about 300 orders a day, ensuring reliable order placement and status updates.")),
    ).toMatchObject({ status: "cut", edit: { after: "Contributed to the order service of a food delivery app processing about 300 orders a day." } });
    expect(
      trim(replaceIn("proj-1", "projects", "Used by 400+ students across two batches.", "Adopted by 400+ students across two batches, streamlining placement drive tracking and increasing application visibility.")),
    ).toMatchObject({ status: "cut", edit: { after: "Adopted by 400+ students across two batches." } });
  });

  it("also cuts after a dash, 'to' and 'which', placeholders included", () => {
    const src = "built rest endpoints for a dashboard";
    expect(cutUnverifiedOutcomes("Built REST endpoints for a dashboard — boosting team productivity.", src)).toEqual({ text: "Built REST endpoints for a dashboard.", cut: 1 });
    expect(cutUnverifiedOutcomes("Built REST endpoints to improve dashboard speed.", src)).toEqual({ text: "Built REST endpoints.", cut: 1 });
    expect(cutUnverifiedOutcomes("Built REST endpoints for a dashboard, which enabled faster audits.", src)).toEqual({ text: "Built REST endpoints for a dashboard.", cut: 1 });
    expect(cutUnverifiedOutcomes("Built REST endpoints for a dashboard, reducing error rate by [X]%.", src).text).toBe("Built REST endpoints for a dashboard.");
    expect(cutUnverifiedOutcomes("Built REST endpoints for a dashboard, thereby resulting in happier users.", src).cut).toBe(1);
  });

  it("fixes from the v6 baseline: lead-in words, 'and' clauses, numeric results, summaries", () => {
    const src = "placement-cell portal for tracking drives and student applications.";
    expect(cutUnverifiedOutcomes("Placement-cell portal for tracking campus drives and student applications, designed to streamline recruitment workflows.", src).text)
      .toBe("Placement-cell portal for tracking campus drives and student applications.");
    expect(cutUnverifiedOutcomes("Enhanced the order service, supporting ~300 daily orders and improving request handling reliability.", "worked on the order service that handles about 300 orders a day").text)
      .toBe("Enhanced the order service, supporting ~300 daily orders.");
    // "and improving" without an earlier comma is part of the student's own action.
    expect(cutUnverifiedOutcomes("Designed and improving the order service.", "the order service").cut).toBe(0);
    const QUERY = "Cut a slow report query from 4s to 300ms by adding PostgreSQL indexes.";
    // A measured change the bullet states ("Cut … from 4s to 300ms"), restated with a verb of the same family: kept,
    // with or without a space between number and unit.
    const numeric = replaceIn("exp-1", "experience", QUERY, "Optimized report query performance by adding PostgreSQL indexes, reducing execution time from 4s to 300ms.");
    expect(trim(numeric)).toEqual({ status: "unchanged", edit: numeric });
    const spaced = replaceIn("exp-1", "experience", QUERY, "Optimized PostgreSQL query performance by adding indexes, reducing execution time from 4 s to 300 ms.");
    expect(trim(spaced)).toEqual({ status: "unchanged", edit: spaced });
    expect(filterSuggestions(resume, [spaced]).kept).toHaveLength(1);
    // Other numbers, another order, or a verb of another family: cut.
    expect(cutUnverifiedOutcomes("Added indexes, reducing execution time from 5s to 300ms.", QUERY.toLowerCase()).cut).toBe(1);
    expect(cutUnverifiedOutcomes("Added indexes, reducing execution time from 300ms to 4s.", QUERY.toLowerCase()).cut).toBe(1);
    expect(cutUnverifiedOutcomes("Added indexes, enabling reports from 4s to 300ms.", QUERY.toLowerCase()).cut).toBe(1);
    expect(joinNumberUnits("from 4 s to 300 ms, 40 %")).toBe("from 4s to 300ms, 40%");
    // A summary sums up the resume: an activity stated elsewhere in it is kept.
    const summary: ResumeEdit = {
      id: "sum", op: "replace", target: { section: "summary", field: "summary" }, before: resume.summary!,
      after: "Computer Science undergraduate with internship experience building REST APIs in Node.js/Express, optimizing PostgreSQL queries.",
      reason: "r",
    };
    expect(trim(summary)).toEqual({ status: "unchanged", edit: summary });
    // ...but not one the resume never mentions.
    expect(trim({ ...summary, after: `${summary.after.replace(/\.$/, "")}, improving system scalability.` })).toMatchObject({
      status: "cut",
      edit: { after: summary.after },
    });
  });

  it("the eval's added clauses: supported only by the words of the text it rewrites, never by a number alone", () => {
    const UI = ResumeSchema.parse(UI_ENGINEER_RESUME);
    const AGENTS = "Built reusable React components with Redux for an internal support dashboard used by 40 agents";
    // "40" and "agents" are in the bullet, "accessible" only in another bullet of the job: cut.
    const agents = replaceIn("exp-work", "experience", AGENTS, "Built reusable, responsive React components with Redux for an internal support dashboard, enhancing accessibility for 40 agents");
    expect(trimUnverifiedOutcome(UI, agents)).toMatchObject({ status: "cut", edit: { after: "Built reusable, responsive React components with Redux for an internal support dashboard" } });
    // ...and once cut it lost "40": the whole filter rejects it.
    expect(filterSuggestions(UI, [agents]).kept).toEqual([]);
    expect(cutUnverifiedOutcomes("Created a detailed 3D model of the pump frame using SolidWorks, adhering to engineering drawing standards.", "Made the 3D model of the pump frame in SolidWorks.").text)
      .toBe("Created a detailed 3D model of the pump frame using SolidWorks.");
    expect(cutUnverifiedOutcomes("Participated in a village cleanliness drive, applying systematic planning skills.", "Took part in a village cleanliness drive.").text)
      .toBe("Participated in a village cleanliness drive.");
    expect(cutUnverifiedOutcomes("Built a responsive budget planner with React and Chart.js, delivering accessible visual reports", "Built a responsive budget planner with React and Chart.js charts").text)
      .toBe("Built a responsive budget planner with React and Chart.js");
    expect(cutUnverifiedOutcomes("Built responsive landing pages with HTML5, CSS3 and JavaScript, ensuring cross-browser accessibility", "Built responsive landing pages with HTML5, CSS3 and JavaScript").cut).toBe(1);
    expect(cutUnverifiedOutcomes("Fixed the report query, resulting in faster reports.", "Fixed the report query.").cut).toBe(1);
    // Stated in the bullet itself: kept.
    expect(cutUnverifiedOutcomes("Added Redis caching, reducing page load time.", "Reduced page load time by adding Redis caching.").cut).toBe(0);
  });

  it("keeps an outcome the original entry already states", () => {
    const LOAD = "Reduced page load time by adding Redis caching to the product page.";
    const doc = ResumeSchema.parse({ ...sampleResume, experience: [{ ...sampleResume.experience[0]!, bullets: [LOAD] }] });
    const edit = replaceIn("exp-1", "experience", LOAD, "Added Redis caching to the product page, reducing page load time by [X]%.");
    expect(trimUnverifiedOutcome(doc, edit)).toEqual({ status: "unchanged", edit });
    // Same words, but the entry never says anything got better or faster: cut.
    expect(cutUnverifiedOutcomes("Built the order service, improving the order service.", "built the order service").cut).toBe(1);
  });

  it("never touches a leading outcome verb (the student's own action)", () => {
    const edit = replaceIn("exp-1", "experience", BULLET_0, "Improved the UPI reconciliation dashboard by building 6 REST endpoints in Node.js/Express.");
    expect(trim(edit)).toEqual({ status: "unchanged", edit });
    expect(cutUnverifiedOutcomes("Enabling faster audits was the goal. Built REST endpoints.", "built rest endpoints").cut).toBe(0);
  });

  it("rejects a suggestion that was only an outcome clause", () => {
    // The rewrite only appended a clause: once cut, nothing changes.
    expect(trim(replaceIn("exp-1", "experience", BULLET_0, BULLET_0.replace(/\.$/, ", improving performance.")))).toMatchObject({ status: "empty" });
    // Too little left to be a bullet.
    expect(trim(replaceIn("exp-1", "experience", BULLET_0, "Built endpoints, improving performance."))).toMatchObject({ status: "empty" });
  });

  it("leaves removals and skill / tech-stack entries alone", () => {
    const add = { id: "a", op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after: "Supabase", reason: "r" } as ResumeEdit;
    expect(trim(add)).toEqual({ status: "unchanged", edit: add });
  });
});

describe("shape rules: addedItem and badRewrite", () => {
  const edit = (e: Partial<ResumeEdit> & Pick<ResumeEdit, "op" | "target">) => ({ id: "r", reason: "r", ...e }) as ResumeEdit;

  it("addedItem: a new line, item or section the resume doesn't have", () => {
    // "Relevant coursework" as a new education highlight; a new bullet; text in an empty description.
    expect(isAddedItem(edit({ op: "add", target: { section: "education", itemId: "edu-1", field: "highlights" }, after: "Relevant coursework: DBMS, OS." }))).toBe(true);
    expect(isAddedItem(edit({ op: "add", target: { section: "experience", itemId: "exp-1", field: "bullets" }, after: "Wrote unit tests." }))).toBe(true);
    expect(isAddedItem(edit({ op: "replace", target: { section: "positionsOfResponsibility", itemId: "por-1", field: "description" }, before: "", after: "Led a team of 8." }))).toBe(true);
  });

  it("addedItem: skills, tech stacks and an empty headline or summary may grow; rewrites never count", () => {
    expect(isAddedItem(edit({ op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after: "Express" }))).toBe(false);
    expect(isAddedItem(edit({ op: "add", target: { section: "projects", itemId: "proj-1", field: "techStack" }, after: "Supabase" }))).toBe(false);
    expect(isAddedItem(edit({ op: "replace", target: { section: "summary", field: "summary" }, before: "", after: "CSE student building REST APIs." }))).toBe(false);
    expect(isAddedItem(edit({ op: "replace", target: { section: "personal", field: "headline" }, before: "", after: "B.Tech CSE student" }))).toBe(false);
    expect(isAddedItem(replaceBullet("Developed 6 REST endpoints in Node.js/Express."))).toBe(false);
  });

  it("badRewrite: a one-word rewrite of a bullet or summary; skill entries are fine", () => {
    expect(isBadRewrite(replaceBullet("Express"))).toBe(true);
    expect(isBadRewrite(edit({ op: "replace", target: { section: "summary", field: "summary" }, before: "x y z", after: " Backend " }))).toBe(true);
    expect(isBadRewrite(replaceBullet("Developed 6 REST endpoints."))).toBe(false);
    expect(isBadRewrite(edit({ op: "add", target: { section: "skills", itemId: "sk-2", field: "skills" }, after: "Express" }))).toBe(false);
    expect(isBadRewrite(edit({ op: "replace", target: { section: "skills", itemId: "sk-2", field: "skills", index: 0 }, before: "Node.js", after: "Node" }))).toBe(false);
  });

  it("a word after a headline separator (· or |) isn't a proper noun: 'Aspiring' may change, 'CSE' may not", () => {
    const resume = base();
    const headline = (after: string): ResumeEdit =>
      edit({ op: "replace", target: { section: "personal", field: "headline" }, before: resume.personal.headline!, after });
    expect(protectedTerms(resume.personal.headline!, resume).terms).not.toContain("aspiring");
    expect(checkNeverDrop(resume, headline("Final-year B.Tech CSE student · Backend developer (Node.js, PostgreSQL)"))).toEqual({ ok: true });
    expect(checkNeverDrop(resume, headline("Final-year B.Tech Computer Science student · Backend developer"))).toEqual({ ok: false, dropped: ["cse"] });
    expect(inventedTerms("Final-year B.Tech CSE student | Backend developer", resumeCorpus(resume))).toEqual([]);
  });
});

describe("analysis: an accepted rewrite after the list was reordered", () => {
  it("reorder [A,B] -> [B,A], then the rewrite of A (index 0 when proposed) lands on A, now in position 2", () => {
    const base = ResumeSchema.parse(sampleResume);
    const [a, b] = base.experience[0]!.bullets as [string, string];
    const reordered = applyResumeEdits(base, [
      { id: "r", op: "reorder", target: { section: "experience", itemId: "exp-1", field: "bullets" }, before: [a, b], after: [b, a], reason: "r" },
    ]);
    expect(reordered.ok).toBe(true);
    if (!reordered.ok) return;
    const rewrite = { id: "s", op: "replace" as const, target: { section: "experience" as const, itemId: "exp-1", field: "bullets", index: 0 }, before: a, after: "A rewritten.", reason: "r" };
    expect(editStatus(reordered.resume, rewrite)).toBe("pending");
    const result = applyResumeEdits(reordered.resume, [rewrite]);
    expect(result.ok && result.resume.experience[0]!.bullets).toEqual([b, "A rewritten."]);
  });
});


describe("no added leadership verbs (inflation)", () => {
  const ui = ResumeSchema.parse(UI_ENGINEER_RESUME);
  const bullet = (resume: typeof ui, index: number, after: string) =>
    checkUnverifiedClaims(resume, {
      op: "replace",
      target: { section: "experience", itemId: "exp-work", field: "bullets", index },
      before: resume.experience.find((e) => e.id === "exp-work")!.bullets[index]!,
      after,
      reason: "",
    });
  const migrated = ResumeSchema.parse({
    ...UI_ENGINEER_RESUME,
    experience: ui.experience.map((e) =>
      e.id === "exp-work" ? { ...e, bullets: e.bullets!.map((b, i) => (i === 5 ? "Migrated 30 JavaScript modules to TypeScript" : b)) } : e,
    ),
  });

  it("rejects 'Drove TypeScript adoption' when the bullet only says 'Migrated'", () => {
    expect(bullet(migrated, 5, "Drove TypeScript adoption by migrating 30 JavaScript modules to TypeScript")).toEqual({ ok: false, found: ["drove"] });
    for (const [verb, after] of [
      ["led", "Led the migration of 30 JavaScript modules to TypeScript"],
      ["spearheaded", "Spearheaded the migration of 30 JavaScript modules to TypeScript"],
      ["owned", "Owned the migration of 30 JavaScript modules to TypeScript"],
      ["headed", "Headed the migration of 30 JavaScript modules to TypeScript"],
      ["managed", "Managed the migration of 30 JavaScript modules to TypeScript"],
      ["architected", "Architected the migration of 30 JavaScript modules to TypeScript"],
      ["championed", "Championed TypeScript by migrating 30 JavaScript modules"],
      ["driving", "Migrated 30 JavaScript modules to TypeScript, driving type safety"],
    ] as const) {
      expect(bullet(migrated, 5, after), after).toEqual({ ok: false, found: [verb] });
    }
  });

  it("allows it when the original already says led / drove", () => {
    // The fixture's own bullet: "Led the migration of 30 JavaScript modules to TypeScript".
    expect(bullet(ui, 5, "Drove TypeScript adoption by migrating 30 JavaScript modules to TypeScript")).toEqual({ ok: true });
  });

  it("checks the rewritten bullet, not its neighbours", () => {
    // exp-work has "Led …" in bullet 5; bullet 0 still can't gain "Spearheaded".
    expect(bullet(ui, 0, "Spearheaded reusable React components with Redux for an internal support dashboard used by 40 agents")).toMatchObject({ ok: false });
  });

  it("leaves technical uses alone", () => {
    expect(bullet(migrated, 5, "Migrated 30 JavaScript modules to TypeScript for test-driven, data-driven development")).toEqual({ ok: true });
    expect(bullet(migrated, 5, "Migrated 30 JavaScript modules to TypeScript and managed app state with Redux")).toEqual({ ok: true });
    expect(bullet(ui, 1, "Integrated REST APIs for billing and user management screens in React")).toEqual({ ok: true });
  });

  it("summary and headline: supported by anything in the resume", () => {
    const summary = (resume: typeof ui, after: string) =>
      checkUnverifiedClaims(resume, { op: "replace", target: { section: "summary", field: "summary" }, before: resume.summary!, after, reason: "" });
    expect(summary(migrated, "Frontend engineer who led a TypeScript migration.")).toEqual({ ok: false, found: ["led"] });
    expect(summary(ui, "Frontend engineer who led a TypeScript migration.")).toEqual({ ok: true });
  });
});
