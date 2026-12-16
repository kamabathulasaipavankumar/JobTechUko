import { type Resume, type ResumeStyle, type TemplateId } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { ResumeTemplate } from "./index";
import { renderResumePdf } from "./pdf";
import { onePageResume, twoPageResume } from "./test-fixtures";

/**
 * Existing resumes must render exactly as before new layout options were
 * added: these snapshots were taken on the renderer BEFORE the options
 * existed (main 5bcdafc), for every template, with no style and with the
 * older style settings. Never update them to make a layout change pass:
 * a difference here means a stored resume now looks different.
 */

const styled = (r: Resume, templateId: TemplateId, style?: ResumeStyle): Resume => ({ ...r, meta: { ...r.meta, templateId, style } });

const STYLES: Record<string, ResumeStyle | undefined> = {
  none: undefined,
  older: { font: "tinos", accent: "teal", dateFormat: "numeric", headerAlign: "center", bodySize: 110, sectionSpacing: 80, marginX: 0.6 },
};

/** Each PDF page's text lines, top to bottom, with their baseline (pt, one decimal) and x of the first item. */
async function pdfLines(pdf: Buffer): Promise<string[][]> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const pages: string[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const content = await (await doc.getPage(i)).getTextContent();
    const byY = new Map<number, { x: number; text: string }[]>();
    for (const it of content.items as { str: string; transform: number[] }[]) {
      if (!it.str.trim()) continue;
      const y = Math.round(it.transform[5]! * 10) / 10;
      byY.set(y, [...(byY.get(y) ?? []), { x: it.transform[4]!, text: it.str }]);
    }
    pages.push(
      [...byY.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([y, parts]) => {
          const sorted = parts.sort((a, b) => a.x - b.x);
          return `${y} @${Math.round(sorted[0]!.x * 10) / 10} ${sorted.map((p) => p.text).join(" ").replace(/\s+/g, " ").trim()}`;
        }),
    );
  }
  return pages;
}

describe.each(["classic", "modern", "compact"] as const)("%s renders exactly as before", (id) => {
  describe.each(Object.keys(STYLES))("style: %s", (styleName) => {
    it.each([
      ["one page", onePageResume],
      ["two pages", twoPageResume],
    ] as const)("HTML (%s)", (_, base) => {
      expect(renderToStaticMarkup(<ResumeTemplate resume={styled(base, id, STYLES[styleName])} embedded />)).toMatchSnapshot();
    });

    it("PDF text lines and positions", async () => {
      expect(await pdfLines(await renderResumePdf(styled(twoPageResume, id, STYLES[styleName])))).toMatchSnapshot();
    }, 30_000);
  });
});
