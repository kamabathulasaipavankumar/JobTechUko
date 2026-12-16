import { expect, it } from "vitest";
import { newResumeMeta, selectTemplate, templateSectionOrder } from "./resume-factory";
import { ResumeSchema, SectionKeySchema, TEMPLATE_IDS } from "./schemas/resume";
import { sampleResume } from "./fixtures/sample-resume";

it("moves only untouched orders with the preset, including after serialization", () => {
  const meta = newResumeMeta();
  for (const id of TEMPLATE_IDS) {
    const next = selectTemplate(meta, id);
    expect(next.sectionOrder).toEqual(templateSectionOrder(id));
    expect([...next.sectionOrder].sort()).toEqual([...SectionKeySchema.options].sort());
    expect(selectTemplate(JSON.parse(JSON.stringify(next)), "first-step")).toEqual(meta);
  }
  expect(selectTemplate(meta, "professional").sectionOrder[0]).toBe("experience");
  expect(selectTemplate({ ...meta, useTemplateOrder: false }, "professional").sectionOrder).toEqual(meta.sectionOrder);
  expect(selectTemplate({ ...meta, sectionOrder: ["skills", "projects"] }, "graduate").sectionOrder).toEqual(["skills", "projects"]);
});

it("preserves unmarked legacy orders even when they match an original preset", () => {
  const { meta } = ResumeSchema.parse({ ...sampleResume, meta: {} });
  expect(meta.templateId).toBe("classic");
  expect(selectTemplate(meta, "graduate").sectionOrder).toEqual(meta.sectionOrder);
});
