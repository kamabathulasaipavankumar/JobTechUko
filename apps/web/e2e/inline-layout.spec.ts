import { expect, test } from "./fixtures";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ORIGINAL_LAYOUT_SAMPLE, ORIGINAL_TEMPLATE, TEMPLATE_IDS, chooseTemplate } from "@jobtechuko/shared";
import { ResumeTemplate, fontFaceCss, getResumeSpec, pageCapacity, paginate } from "@jobtechuko/templates";
import { twoPageResume } from "../../../packages/templates/src/test-fixtures";

test("inactive field tags preserve block geometry and pagination across layouts", async ({page}) => {
  await page.goto("/login");
  const meta = {...twoPageResume.meta, style:{ originalLayout:ORIGINAL_LAYOUT_SAMPLE }};
  for (const choice of [...TEMPLATE_IDS, ORIGINAL_TEMPLATE] as const) {
    await test.step(choice, async () => {
      const resume = { ...twoPageResume, meta:chooseTemplate(meta,choice) };
      const spec = getResumeSpec(resume);
      const render = async (findFields:boolean) => {
        const html = renderToStaticMarkup(createElement(ResumeTemplate,{resume,embedded:true,findFields}));
        await page.setContent('<base href="'+page.url()+'"><style>'+fontFaceCss(spec.font.family)+'</style>'+html);
        const blocks = await page.evaluate(async () => {
          await document.fonts.ready;
          return Array.from(document.querySelectorAll<HTMLElement>("[data-block]"), node => ({
            width: node.getBoundingClientRect().width,
            height: node.getBoundingClientRect().height * 0.75,
            gap: Number(node.dataset.gap),
          }));
        });
        expect(blocks.length).toBeGreaterThan(0);
        const breaks = paginate(blocks,pageCapacity(spec));
        expect(breaks.length).toBeGreaterThan(0);
        return {blocks, breaks};
      };
      expect(await render(true)).toEqual(await render(false));
    });
  }
});
