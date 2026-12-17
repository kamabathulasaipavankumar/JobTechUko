import { describe, expect, it } from "vitest";
import { ORIGINAL_LAYOUT_SAMPLE, originalLayoutFixture } from "../fixtures/original-layout";
import { sampleResume } from "../fixtures/sample-resume";
import { buildResumeCard } from "../dashboard/card";
import { applyResumeEdits } from "../edits";
import { buildTailored } from "../tailoring";
import { ORIGINAL_TEMPLATE, chooseTemplate, createEmptyResume, selectOriginalLayout, selectTemplate, templateChoice } from "../resume-factory";
import { ResumeSchema, type Resume } from "../schemas/resume";
import { effectiveStyle, isOriginalLayoutActive, originalLayoutStyle, resetOwnStyle, withoutOriginalLayout } from "./original-layout";

const imported = (): Resume => {
  const r = createEmptyResume({ fullName: "Demo Student", email: "demo@example.test" });
  return { ...r, meta: { ...r.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } } };
};

describe("effective style of 'Your original layout'", () => {
  it("applies only the detected options; an inactive profile changes nothing", () => {
    const r = imported();
    expect(effectiveStyle(r.meta.style)).toBe(r.meta.style);
    const style = effectiveStyle(selectOriginalLayout(r.meta).style)!;
    expect(style).toMatchObject({
      font: "tinos", headerAlign: "center", dateFormat: "numeric",
      layout: {
        contactSeparator: "dot", contactOrder: ["phone", "email", "location", "links"], headingCase: "title", headingColor: "black",
        headingRule: false, sectionTitles: { skills: "Technical Skills", experience: "Work Experience" },
        entryLayout: "company-first", projectTech: "inline", datePosition: "inline",
      },
    });
    // Not detected: First Step keeps its own choice (no value is invented).
    for (const key of ["accent", "bodySize", "marginX"] as const) expect(style).not.toHaveProperty(key);
    for (const key of ["headingWeight", "skillsLayout", "projectOrg"] as const) expect(style.layout).not.toHaveProperty(key);
  });

  it("only detected options: a profile with just a font sets just the font", () => {
    expect(originalLayoutStyle(originalLayoutFixture({ font: "lato" }))).toEqual({ font: "lato", layout: {} });
  });

  it("the student's own settings and section renames win over the profile", () => {
    const meta = selectOriginalLayout(imported().meta);
    const style = effectiveStyle({
      ...meta.style,
      font: "inter",
      layout: { headingCase: "upper", sectionTitles: { skills: "Skills & Tools" } },
    })!;
    expect(style.font).toBe("inter");
    expect(style.headerAlign).toBe("center");
    expect(style.layout).toMatchObject({ headingCase: "upper", contactSeparator: "dot", sectionTitles: { skills: "Skills & Tools", experience: "Work Experience" } });
  });

  it("stays valid style data", () => {
    const meta = selectOriginalLayout(imported().meta);
    expect(ResumeSchema.parse({ ...imported(), meta: { ...meta, style: effectiveStyle(meta.style) } }).meta.style?.font).toBe("tinos");
  });
});

describe("choosing templates", () => {
  it("'Your original layout': First Step, the detected order first, the profile switched on", () => {
    const r = imported();
    const meta = chooseTemplate(r.meta, ORIGINAL_TEMPLATE);
    expect(meta.templateId).toBe("first-step");
    expect(isOriginalLayoutActive(meta)).toBe(true);
    expect(templateChoice(meta)).toBe(ORIGINAL_TEMPLATE);
    expect(meta.sectionOrder.slice(0, 5)).toEqual(["summary", "skills", "experience", "projects", "education"]);
    expect(new Set(meta.sectionOrder)).toEqual(new Set(r.meta.sectionOrder));
    expect(meta.useTemplateOrder).toBe(false);
  });

  it("another template keeps the profile, and choosing the original again restores it", () => {
    const original = chooseTemplate(imported().meta, ORIGINAL_TEMPLATE);
    const classic = chooseTemplate(original, "classic");
    expect(classic.templateId).toBe("classic");
    expect(templateChoice(classic)).toBe("classic");
    expect(classic.style?.originalLayout).toEqual(ORIGINAL_LAYOUT_SAMPLE);
    expect(isOriginalLayoutActive(classic)).toBe(false);
    expect(effectiveStyle(classic.style)?.font).toBeUndefined();
    // Moved around under Classic: the detected order comes back first; sections the PDF
    // didn't show keep the student's latest order after them.
    const moved = [...classic.sectionOrder].reverse();
    const back = chooseTemplate({ ...classic, sectionOrder: moved }, ORIGINAL_TEMPLATE);
    expect(back.sectionOrder).toEqual([...original.sectionOrder.slice(0, 5), ...moved.filter((k) => !original.sectionOrder.slice(0, 5).includes(k))]);
    expect({ ...back, sectionOrder: [] }).toEqual({ ...original, sectionOrder: [] });
  });

  it("without a profile there is nothing to choose: the meta stays", () => {
    const r = createEmptyResume({ fullName: "Demo Student", email: "demo@example.test" });
    expect(selectOriginalLayout(r.meta)).toBe(r.meta);
    expect(templateChoice(r.meta)).toBe("first-step");
    // A flag left without a profile does nothing.
    expect(isOriginalLayoutActive({ style: { useOriginalLayout: true } })).toBe(false);
  });

  it("switching template keeps the student's own style settings", () => {
    const meta = { ...chooseTemplate(imported().meta, ORIGINAL_TEMPLATE) };
    meta.style = { ...meta.style, bodySize: 110 };
    expect(selectTemplate(meta, "modern").style).toEqual({ originalLayout: ORIGINAL_LAYOUT_SAMPLE, bodySize: 110 });
    expect(withoutOriginalLayout(meta.style)).not.toHaveProperty("useOriginalLayout");
  });
});

it("the dashboard card's thumbnail carries the original layout as plain settings, not the profile", () => {
  const base = ResumeSchema.parse(sampleResume);
  const r: Resume = { ...base, meta: chooseTemplate({ ...base.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } }, ORIGINAL_TEMPLATE) };
  const thumb = buildResumeCard(r, "1:x").thumb!;
  expect(thumb.meta.style).not.toHaveProperty("originalLayout");
  expect(thumb.meta.style).not.toHaveProperty("useOriginalLayout");
  expect(thumb.meta.style).toMatchObject({ headerAlign: "center", layout: { headingCase: "title" } });
});

it("tailored copies (and any applied edit) keep the profile and the choice", () => {
  const base = ResumeSchema.parse(sampleResume);
  const r: Resume = { ...base, meta: chooseTemplate({ ...base.meta, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } }, ORIGINAL_TEMPLATE) };
  const edited = applyResumeEdits(r, [{ id: "sum", op: "replace", target: { section: "summary", field: "summary" }, before: r.summary!, after: "Final-year student who builds web apps.", reason: "Shorter." }]);
  if (!edited.ok) throw Error(JSON.stringify(edited.failures));
  expect(edited.resume.meta).toEqual(r.meta);
  expect(buildTailored(r, [], []).resume.meta).toEqual(r.meta);
});

describe("resetOwnStyle", () => {
  it("never deletes the detected profile and keeps the original layout chosen", () => {
    const own = { font: "lato", bodySize: 90, originalLayout: ORIGINAL_LAYOUT_SAMPLE } as const;
    expect(resetOwnStyle({ ...own, useOriginalLayout: true })).toEqual({ originalLayout: ORIGINAL_LAYOUT_SAMPLE, useOriginalLayout: true });
    expect(resetOwnStyle(own)).toEqual({ originalLayout: ORIGINAL_LAYOUT_SAMPLE });
    expect(resetOwnStyle({ font: "lato", useOriginalLayout: true })).toBeUndefined();
    expect(resetOwnStyle(undefined)).toBeUndefined();
  });
});
