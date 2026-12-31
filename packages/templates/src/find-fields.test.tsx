import { ORIGINAL_LAYOUT_SAMPLE, ORIGINAL_TEMPLATE, ResumeSchema, TEMPLATE_IDS, chooseTemplate, sampleResume } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { extractText } from "unpdf";
import { expect, it } from "vitest";
import { ResumeTemplate, getResumeSpec } from "./index";
// Loaded with the file (collection has no per-test timeout), not inside the first PDF test.
import { renderResumePdf } from "./pdf";
import { twoPageResume } from "./test-fixtures";

const fixture = ResumeSchema.parse(sampleResume);
fixture.meta.style = { ...fixture.meta.style, originalLayout: ORIGINAL_LAYOUT_SAMPLE };
fixture.education[0]!.highlights = ["Dean's list"];
fixture.experience[0]!.remote = true;
Object.assign(fixture.projects[0]!, {
  organization: "Example", role: "Developer", dates: {start:"2025-01"}, links: fixture.personal.links,
});
fixture.certifications[0]!.credentialUrl = "https://example.com";
const item = {...fixture.positionsOfResponsibility[0]!, description:"Hosted a workshop"};
fixture.positionsOfResponsibility = [item];
fixture.achievements = [{ ...item, id:"award" }];
fixture.extracurriculars = [{ ...item, id:"club" }];

it.each([...TEMPLATE_IDS, ORIGINAL_TEMPLATE])("tags printed leaves only in the editor for %s", choice => {
  const resume = { ...fixture, meta: chooseTemplate(fixture.meta, choice) };
  const html = (active: boolean) => renderToStaticMarkup(<ResumeTemplate embedded resume={resume} findFields={active} />);
  const active = html(true);
  const normal = html(false);
  expect(normal).not.toContain("data-find");
  expect(active.replace(/<span data-find="[^"]+">([^<]*)<\/span>/g, "$1")).toBe(normal);
  const tags = [...active.matchAll(/data-find="([^"]+)"/g)].map(m => m[1]);
  const expected = ["personal::fullName","personal::headline","personal::phone","personal::email","personal::city","personal::state","personal::links:0","personal::links:1","summary::heading","summary::summary"];
  for (const [section, rows] of Object.entries(resume)) {
    if (!Array.isArray(rows) || !rows.length) continue;
    expected.push(section + "::heading");
    for (const row of rows) {
      for (const [key, value] of Object.entries(row)) {
        if (!value || key === "id" || (key === "level" && "degree" in row && row.degree)) continue;
        if (key === "category" && getResumeSpec(resume).skills === "list") continue;
        const tag = [section, row.id, key].join(":");
        if (Array.isArray(value)) value.forEach((_, i) => expected.push(tag + ":" + i));
        else expected.push(tag);
      }
    }
  }
  expect(tags.sort()).toEqual(expected.sort());
});

it.each([...TEMPLATE_IDS, ORIGINAL_TEMPLATE])("inactive preview leaves PDF pages and text unchanged for %s", async choice => {
  const resume = { ...twoPageResume, meta: chooseTemplate({ ...twoPageResume.meta, style:fixture.meta.style },choice) };
  const pages = async () => (await extractText(new Uint8Array(await renderResumePdf(resume)), {mergePages:false})).text;
  const before = await pages();
  expect(before.length).toBeGreaterThan(1);
  renderToStaticMarkup(<ResumeTemplate embedded resume={resume} findFields />);
  expect(await pages()).toEqual(before);
});
