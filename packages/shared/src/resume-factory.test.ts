import { expect, it } from "vitest";
import { createEmptyResume, newResumeMeta, selectTemplate, templateSectionOrder } from "./resume-factory";
import { ResumeSchema, SectionKeySchema, TEMPLATE_IDS } from "./schemas/resume";
import { sampleResume } from "./fixtures/sample-resume";
import { experiencedResume } from "./fixtures/experienced-resume";

it("moves only untouched orders with the preset, including after serialization", () => {
  const meta = newResumeMeta();
  for (const id of TEMPLATE_IDS) {
    const next = selectTemplate(meta, id);
    expect(next.sectionOrder).toEqual(templateSectionOrder(id));
    expect([...next.sectionOrder].sort()).toEqual([...SectionKeySchema.options].sort());
    expect(selectTemplate(JSON.parse(JSON.stringify(next)), "first-step")).toEqual(meta);
  }
  expect(selectTemplate(meta, "professional").sectionOrder[1]).toBe("experience");
  expect(selectTemplate({ ...meta, useTemplateOrder: false }, "professional").sectionOrder).toEqual(meta.sectionOrder);
  expect(selectTemplate({ ...meta, sectionOrder: ["skills", "projects"] }, "graduate").sectionOrder).toEqual(["skills", "projects"]);
});

it("preserves unmarked legacy orders even when they match an original preset", () => {
  const { meta } = ResumeSchema.parse({ ...sampleResume, meta: {} });
  expect(meta.templateId).toBe("classic");
  expect(selectTemplate(meta, "graduate").sectionOrder).toEqual(meta.sectionOrder);
});

it.each(TEMPLATE_IDS)("%s puts Summary first and honours a custom order on switch", id => {
  const main = ["first-step", "graduate", "intern-ready"].includes(id)
    ? ["education", "projects", "skills", "experience"]
    : ["modern", "stack", "builder"].includes(id)
      ? ["skills", "projects", "experience", "education"]
      : ["experience", "projects", "skills", "education"];
  const expected = ["summary", ...main, "certifications", "achievements", "positionsOfResponsibility", "extracurriculars", "languages"];
  expect(newResumeMeta(id).sectionOrder).toEqual(expected);
  expect(selectTemplate(newResumeMeta(), id).sectionOrder).toEqual(expected);
  const manual = { ...newResumeMeta(), useTemplateOrder: false, sectionOrder: templateSectionOrder("stack").reverse() };
  expect(selectTemplate(manual, id).sectionOrder).toEqual(manual.sectionOrder);
});

it("starts a first resume education-first and an experienced one with Summary then Experience", () => {
  const who = { fullName: "Asha Rao", email: "asha@example.com" };
  const first = createEmptyResume(who);
  expect(first).toEqual(createEmptyResume({ ...who, start: "first" }));
  expect(first.meta.templateId).toBe("first-step");
  expect(first.meta.sectionOrder.slice(0, 2)).toEqual(["summary", "education"]);
  const worked = createEmptyResume({ ...who, start: "experienced" });
  expect(worked.meta).toEqual(newResumeMeta("professional"));
  expect(worked.meta.sectionOrder.slice(0, 2)).toEqual(["summary", "experience"]);
  // Only the layout differs: no content is seeded.
  expect({ ...worked, meta: first.meta }).toEqual(first);
});

it("keeps the experienced fixture valid, work first and without marks", () => {
  const resume = ResumeSchema.parse(experiencedResume);
  expect(resume.experience.every((e) => e.type === "full_time")).toBe(true);
  expect(resume.education.some((e) => e.score || e.level === "class_10" || e.level === "class_12")).toBe(false);
  expect(JSON.stringify(resume)).not.toMatch(/@(?!example\.com)[a-z]+\./);
});
