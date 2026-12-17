import { ORIGINAL_LAYOUT_SAMPLE, ORIGINAL_TEMPLATE, chooseTemplate, originalLayoutFixture, type Resume } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { FIRST_STEP_SPEC } from "./first-step/first-step-spec";
import { fitToOnePage } from "./fit";
import { LAYOUT_VERSION_WITH_OPTIONS, ResumeTemplate, countResumeBlocks, getDefaultSpec, getResumeSpec, layoutKey } from "./index";
import { renderResumePdfChecked } from "./pdf";
import { A4_HEIGHT_PT } from "./spec";
import { MIN_BODY_PT, MIN_LINE_HEIGHT } from "./style";
import { onePageResume, threePageResume, twoPageResume } from "./test-fixtures";

/**
 * "Your original layout" (`meta.style.originalLayout` + `useOriginalLayout`):
 * First Step with only the detected options, rendered the same way in the
 * HTML preview and the PDF, under the same floors and fit rules.
 */

const withProfile = (r: Resume, profile = ORIGINAL_LAYOUT_SAMPLE): Resume => ({ ...r, meta: { ...r.meta, style: { ...r.meta.style, originalLayout: profile } } });
const original = (r: Resume, profile = ORIGINAL_LAYOUT_SAMPLE): Resume => {
  const p = withProfile(r, profile);
  return { ...p, meta: chooseTemplate(p.meta, ORIGINAL_TEMPLATE) };
};

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const html = (r: Resume, templateId?: Parameters<typeof ResumeTemplate>[0]["templateId"]) =>
  renderToStaticMarkup(<ResumeTemplate resume={r} embedded templateId={templateId} />);
const htmlText = (markup: string) =>
  squash(markup.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"')).replace(/ ,/g, ",");

type Line = { y: number; left: number; right: number; text: string };
async function pdfLines(r: Resume): Promise<Line[][]> {
  const { pdf } = await renderResumePdfChecked(r);
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const pages: Line[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const items = ((await (await doc.getPage(i)).getTextContent()).items as { str: string; transform: number[]; width: number }[]).filter((it) => it.str.trim());
    const byY = new Map<number, typeof items>();
    for (const it of items) {
      const y = Math.round(it.transform[5]! * 2) / 2;
      byY.set(y, [...(byY.get(y) ?? []), it]);
    }
    pages.push([...byY.entries()].sort((a, b) => b[0] - a[0]).map(([y, row]) => {
      const sorted = row.sort((a, b) => a.transform[4]! - b.transform[4]!);
      return { y, left: sorted[0]!.transform[4]!, right: Math.max(...sorted.map((it) => it.transform[4]! + it.width)), text: squash(sorted.map((it) => it.str).join(" ")) };
    }));
  }
  return pages;
}
const pdfText = (pages: Line[][]) => pages.flat().map((l) => l.text).join(" ");
function expectInOrder(text: string, items: string[]) {
  let from = 0;
  for (const item of items) {
    const at = text.indexOf(item, from);
    expect(at, `"${item}" after position ${from} in: ${text.slice(0, 300)}`).toBeGreaterThanOrEqual(0);
    from = at + item.length;
  }
}

const r0 = { ...onePageResume, meta: { ...onePageResume.meta, templateId: "first-step" as const } };

describe("an inactive profile changes nothing", () => {
  it.each(["first-step", "classic", "modern"] as const)("%s renders exactly as without a profile", (id) => {
    const r = { ...r0, meta: { ...r0.meta, templateId: id } };
    expect(html(withProfile(r))).toBe(html(r));
    expect(getResumeSpec(withProfile(r))).toEqual(getResumeSpec(r));
    expect(layoutKey(withProfile(r)).startsWith("1:")).toBe(true);
  });
});

describe("'Your original layout' chosen", () => {
  const r = original(r0);
  const spec = getResumeSpec(r);

  it("applies each detected option", () => {
    expect(spec.font.family).toBe("tinos");
    expect(spec.header.align).toBe("center");
    expect(spec.header.contact).toBe("separator");
    expect(spec.header.separator).toBe("·");
    expect(spec.header.contactOrder).toEqual(["phone", "email", "location", "links"]);
    expect(spec.heading).toMatchObject({ case: "title", color: "ink" });
    // "No line under titles": First Step's bar is a marker, not a rule, so it stays (as in Advanced layout).
    expect(spec.heading.variant).not.toBe("rule");
    expect(spec.titles).toMatchObject({ skills: "Technical Skills", experience: "Work Experience" });
    expect(spec.entry).toEqual({ layout: "company-first", date: "inline" });
    expect(spec.projects.tech).toBe("inline");
    expect(spec.dateFormat).toBe("numeric");
  });

  it("keeps First Step's choice for everything not detected", () => {
    expect(spec.heading.weight).toBe(FIRST_STEP_SPEC.heading.weight);
    expect(spec.paper).toEqual(FIRST_STEP_SPEC.paper);
    expect(spec.skills).toBe(FIRST_STEP_SPEC.skills);
    expect(spec.projects.org).toBe(FIRST_STEP_SPEC.projects.org);
    expect(spec.font.body).toBe(FIRST_STEP_SPEC.font.body);
    expect(spec.page).toEqual(FIRST_STEP_SPEC.page);
    // A profile with only a font changes only the font.
    const fontOnly = getResumeSpec(original(r0, originalLayoutFixture({ font: "lato" })));
    expect({ ...fontOnly, font: { ...fontOnly.font, family: "plus-jakarta-sans" } }).toEqual(FIRST_STEP_SPEC);
  });

  it("the HTML shows it: detected order, titles, contacts and centred name", () => {
    const markup = html(r);
    const text = htmlText(markup);
    expectInOrder(text, [r.personal.fullName, "+91 98765 43210", "·", r.personal.email, "Summary", "Technical Skills", "Work Experience", "Projects", "Education"]);
    expect(markup).toMatch(/data-target="personal::fullName"[^>]*text-align:center/);
    expect(markup).toContain('data-font="tinos"');
  });

  it("the student's own settings and renames win; the defaults spec is the profile's", () => {
    const own: Resume = { ...r, meta: { ...r.meta, style: { ...r.meta.style, font: "inter", layout: { sectionTitles: { skills: "Skills & Tools" } } } } };
    expect(getResumeSpec(own).font.family).toBe("inter");
    expect(getResumeSpec(own).titles).toMatchObject({ skills: "Skills & Tools", experience: "Work Experience" });
    expect(getDefaultSpec(own)).toEqual(spec);
  });

  it("another template shown in its place (a thumbnail) doesn't take the original layout", () => {
    const classic = { ...r, meta: { ...r.meta, templateId: "classic" as const, style: { originalLayout: ORIGINAL_LAYOUT_SAMPLE } } };
    expect(html(r, "classic")).toBe(html(classic));
  });

  it("has its own layout key (stored breaks of the other look never apply)", () => {
    expect(layoutKey(r)).not.toBe(layoutKey(withProfile(r0)));
    expect(layoutKey(r).startsWith(`${LAYOUT_VERSION_WITH_OPTIONS}:`)).toBe(true);
  });
});

describe("HTML / PDF parity and pages", () => {
  it("the preview and the PDF show the same content in the same order", async () => {
    const r = original(twoPageResume);
    const order = [r.personal.fullName, "Summary", "Technical Skills", "Work Experience", r.experience[0]!.organization, r.experience[0]!.role, "Projects", r.projects[0]!.name, "Education", r.education[0]!.institution];
    expectInOrder(htmlText(html(r)), order);
    const pages = await pdfLines(r);
    expectInOrder(pdfText(pages), order);
    // Centred name in the PDF too.
    const name = pages[0]!.find((l) => l.text.includes(r.personal.fullName))!;
    expect(Math.abs((name.left + name.right) / 2 - 595.28 / 2)).toBeLessThan(2);
  }, 60_000);

  it("same blocks in both renderers, no overflow, every line inside the margins", async () => {
    const r = original(threePageResume);
    expect(countResumeBlocks(r)).toBe((html(r).match(/data-block="/g) ?? []).length);
    const spec = getResumeSpec(r);
    const { overflowed } = await renderResumePdfChecked(r);
    expect(overflowed).toBe(false);
    for (const line of (await pdfLines(r)).flat()) {
      expect(line.left, line.text).toBeGreaterThanOrEqual(spec.page.paddingX - 0.5);
      expect(line.right, line.text).toBeLessThanOrEqual(595.28 - spec.page.paddingX + 0.5);
      expect(line.y, line.text).toBeGreaterThanOrEqual(spec.page.paddingY - 1);
      expect(line.y, line.text).toBeLessThanOrEqual(A4_HEIGHT_PT - spec.page.paddingY + 1);
    }
  }, 60_000);

  it("keeps the ATS rules: one column, heading spacing ≤ 8%", () => {
    const r = original(r0);
    const big = getResumeSpec({ ...r, meta: { ...r.meta, style: { ...r.meta.style, headingSize: 130 } } });
    expect(big.heading.letterSpacing / big.heading.size).toBeLessThanOrEqual(0.08);
    expect(html(r)).not.toMatch(/<table|display:grid|column-count/);
  });
});

describe("fit to one page with the original layout", () => {
  it("fits by style only, keeps the profile and the choice, and holds the floors", async () => {
    let long = original(r0);
    for (let i = 0; i < 30 && (await renderResumePdfChecked(long)).pages === 1; i++) {
      long = { ...long, experience: long.experience.map((e, j) => (j === 0 ? { ...e, bullets: [...e.bullets, `Extra detail ${i} about the internship work.`].slice(0, 8) } : e)), achievements: [...long.achievements, { id: `a${i}`, title: `Example award ${i}` }] };
    }
    expect((await renderResumePdfChecked(long)).pages).toBe(2);
    const base = getResumeSpec({ ...long, meta: { ...long.meta, style: undefined } });
    const result = await fitToOnePage(base, long.meta.style, async (style) => (await renderResumePdfChecked({ ...long, meta: { ...long.meta, style } })).pages === 1);
    expect(result.kind).toBe("fits");
    if (result.kind !== "fits") return;
    expect(result.style).toMatchObject({ originalLayout: ORIGINAL_LAYOUT_SAMPLE, useOriginalLayout: true });
    const fitted = getResumeSpec({ ...long, meta: { ...long.meta, style: result.style } });
    expect(fitted.font.family).toBe("tinos");
    expect(fitted.font.body).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(fitted.font.lineHeight).toBeGreaterThanOrEqual(MIN_LINE_HEIGHT);
    const tight = getResumeSpec({ ...long, meta: { ...long.meta, style: { ...long.meta.style, bodySize: 90, lineSpacing: 80 } } });
    expect(tight.font.body).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(tight.font.lineHeight).toBeGreaterThanOrEqual(MIN_LINE_HEIGHT);
  }, 120_000);
});
