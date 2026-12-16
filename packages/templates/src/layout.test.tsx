import { TEMPLATE_IDS, currentPageBreaks, hashResumeLayout, type Resume, type ResumeLayout, type TemplateId } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { fitToOnePage } from "./fit";
import { LAYOUT_VERSION, LAYOUT_VERSION_WITH_OPTIONS, ResumeTemplate, countResumeBlocks, getResumeSpec, layoutKey, usesLayoutOptions } from "./index";
import { renderResumePdfChecked } from "./pdf";
import { A4_HEIGHT_PT } from "./spec";
import { MIN_BODY_PT, MIN_LINE_HEIGHT } from "./style";
import { onePageResume, threePageResume, twoPageResume } from "./test-fixtures";

/**
 * "Advanced layout" (`meta.style.layout`): each option changes the HTML
 * preview and the PDF the same way, through the one layout (ResumeDocument).
 * Without options every template renders exactly as before (regression.test.tsx).
 */

const withLayout = (r: Resume, templateId: TemplateId, layout?: ResumeLayout, extra: object = {}): Resume => ({
  ...r,
  meta: { ...r.meta, templateId, style: { ...extra, ...(layout ? { layout } : {}) } },
});

const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const html = (r: Resume) => renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
// Tags become spaces; a space a tag boundary put before a comma isn't in the rendered text.
const htmlText = (markup: string) =>
  squash(markup.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"')).replace(/ ,/g, ",");

type Line = { y: number; left: number; right: number; text: string };

/** Each PDF page's text lines, top to bottom (runs on one baseline joined left to right). */
async function pdfLines(r: Resume): Promise<Line[][]> {
  const { pdf } = await renderResumePdfChecked(r);
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const pages: Line[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const items = ((await (await doc.getPage(i)).getTextContent()).items as { str: string; transform: number[]; width: number }[]).filter((it) =>
      it.str.trim(),
    );
    const byY = new Map<number, typeof items>();
    for (const it of items) {
      const y = Math.round(it.transform[5]! * 2) / 2;
      byY.set(y, [...(byY.get(y) ?? []), it]);
    }
    pages.push(
      [...byY.entries()]
        .sort((a, b) => b[0] - a[0])
        .map(([y, row]) => {
          const sorted = row.sort((a, b) => a.transform[4]! - b.transform[4]!);
          return {
            y,
            left: sorted[0]!.transform[4]!,
            right: Math.max(...sorted.map((it) => it.transform[4]! + it.width)),
            text: squash(sorted.map((it) => it.str).join(" ")),
          };
        }),
    );
  }
  return pages;
}
const pdfText = (pages: Line[][]) => pages.flat().map((l) => l.text).join(" ");
const lineWith = (pages: Line[][], text: string) => pages.flat().find((l) => l.text.includes(text));

/** Every item is found after the previous one. */
function expectInOrder(text: string, items: string[]) {
  let from = 0;
  for (const item of items) {
    const at = text.indexOf(item, from);
    expect(at, `"${item}" after position ${from} in: ${text.slice(0, 300)}`).toBeGreaterThanOrEqual(0);
    from = at + item.length;
  }
}

const r0 = onePageResume;
const exp = r0.experience[0]!;
const proj = r0.projects[0]!;

describe("layout options: defaults", () => {
  it.each(TEMPLATE_IDS)("%s: an empty layout renders exactly like no style", (id) => {
    expect(html(withLayout(r0, id, {}))).toBe(html({ ...r0, meta: { ...r0.meta, templateId: id, style: undefined } }));
    expect(html(withLayout(r0, id, { v: 1 }))).toBe(html({ ...r0, meta: { ...r0.meta, templateId: id, style: undefined } }));
  });

  it("is part of the layout key", () => {
    expect(layoutKey(withLayout(r0, "classic", { datePosition: "inline" }))).not.toBe(layoutKey(withLayout(r0, "classic", {})));
  });
});

describe("layout options: stored page breaks", () => {
  // Saved before layout options existed: key = hashResumeLayout(resume, 1) (LAYOUT_VERSION was 1).
  const OLD_STYLE = Object.freeze({ font: "tinos", accent: "teal", dateFormat: "numeric", headerAlign: "center", bodySize: 110 } as const);
  const old = (r: Resume, style?: object): Resume => ({ ...r, meta: { ...r.meta, style } });
  const stored = (r: Resume, breaks: number[]) => ({ key: hashResumeLayout(r, 1), breaks });

  it("versions: 1 without options (unchanged), 2 with them", () => {
    expect(LAYOUT_VERSION).toBe(1);
    expect(LAYOUT_VERSION_WITH_OPTIONS).toBe(2);
  });

  it("a resume without layout options keeps the key it was stored under, so its breaks are reused", () => {
    // Pinned: the key main computed for this fixture. If it changes, every stored break goes stale.
    expect(layoutKey(twoPageResume)).toBe("1:1b8ec17225331a");
    for (const r of [twoPageResume, old(twoPageResume, OLD_STYLE), old(onePageResume, { marginX: 0.6 })]) {
      expect(layoutKey(r)).toBe(hashResumeLayout(r, 1));
      expect(currentPageBreaks(stored(r, [12]), layoutKey(r))).toEqual([12]);
    }
  });

  it.each([{}, { v: 1 }, { sectionTitles: {} }, { v: 1, sectionTitles: { skills: undefined } }] as ResumeLayout[])(
    "a layout that sets no option (%o) counts as none: version 1",
    (layout) => {
      expect(usesLayoutOptions(layout)).toBe(false);
      expect(layoutKey(withLayout(r0, "classic", layout)).startsWith("1:")).toBe(true);
    },
  );

  it("a resume with layout options gets version 2: breaks stored under version 1 are not reused, fresh ones are", () => {
    for (const layout of [{ datePosition: "inline" }, { sectionTitles: { skills: "Technical Skills" } }, { v: 1, headingRule: false }] as ResumeLayout[]) {
      const r = withLayout(twoPageResume, "classic", layout, OLD_STYLE);
      expect(usesLayoutOptions(layout)).toBe(true);
      expect(layoutKey(r).startsWith("2:")).toBe(true);
      expect(currentPageBreaks(stored(r, [12]), layoutKey(r))).toBeNull();
      expect(currentPageBreaks({ key: layoutKey(r), breaks: [11] }, layoutKey(r))).toEqual([11]);
    }
  });
});

describe.each(TEMPLATE_IDS)("%s: each option in the preview and the PDF", (id) => {
  it("contact separator: dot, pipe or none", async () => {
    for (const [sep, glyph] of [["dot", "·"], ["pipe", "|"]] as const) {
      const r = withLayout(r0, id, { contactSeparator: sep });
      const expected = `${r0.personal.email} ${glyph} `;
      expect(htmlText(html(r))).toContain(expected);
      expect(lineWith(await pdfLines(r), r0.personal.email)!.text).toContain(expected);
    }
    const none = withLayout(r0, id, { contactSeparator: "none" });
    expect(lineWith(await pdfLines(none), r0.personal.email)!.text).not.toMatch(/[|·]/);
  }, 30_000);

  it("contact order", async () => {
    const r = withLayout(r0, id, { contactOrder: ["links", "location", "phone", "email"] });
    const order = ["github.com/example", "Coimbatore", "+91", r0.personal.email];
    expectInOrder(htmlText(html(r)), order);
    expectInOrder(lineWith(await pdfLines(r), r0.personal.email)!.text, order);
  }, 30_000);

  it("heading case: Title keeps the titles as written; UPPER draws capitals (the HTML text stays as written for ATS)", async () => {
    const title = withLayout(r0, id, { headingCase: "title" });
    expect(html(title)).toMatch(/<h3[^>]*text-transform:none[^>]*>Education<\/h3>/);
    expect(pdfText(await pdfLines(title))).toContain("Education");
    expect(pdfText(await pdfLines(title))).not.toContain("EDUCATION");
    const upper = withLayout(r0, id, { headingCase: "upper" });
    expect(html(upper)).toMatch(/<h3[^>]*text-transform:uppercase[^>]*>Education<\/h3>/);
    expect(pdfText(await pdfLines(upper))).toContain("EDUCATION");
  }, 30_000);

  it("heading weight and colour", () => {
    const spec = getResumeSpec(withLayout(r0, id, { headingWeight: "semibold", headingColor: "black" }));
    expect(html(withLayout(r0, id, { headingWeight: "semibold", headingColor: "black" }))).toMatch(
      new RegExp(`<h3[^>]*font-weight:600[^>]*color:${spec.paper.ink}`),
    );
    expect(html(withLayout(r0, id, { headingColor: "accent" }))).toMatch(new RegExp(`<h3[^>]*color:${spec.paper.accent}`));
  });

  it("heading rule on and off", () => {
    const rule = (markup: string) => (markup.match(/<div style="[^"]*border-bottom-width[^"]*"><h3/g) ?? []).length;
    expect(rule(html(withLayout(r0, id, { headingRule: true })))).toBeGreaterThan(0);
    expect(rule(html(withLayout(r0, id, { headingRule: false })))).toBe(0);
  });

  it("section title overrides, per resume, as real text an ATS reads", async () => {
    const r = withLayout(r0, id, { headingCase: "title", sectionTitles: { skills: "Technical Skills", projects: "Academic Projects" } });
    const text = htmlText(html(r));
    expect(text).toContain("Technical Skills");
    expect(text).toContain("Academic Projects");
    expect(html(r)).not.toMatch(/<h3[^>]*>Skills<\/h3>/);
    const pdf = pdfText(await pdfLines(r));
    expect(pdf).toContain("Technical Skills");
    expect(pdf).toContain("Academic Projects");
  }, 30_000);

  it("entry layout: company-first puts Company and location on one row, then the italic role and dates", async () => {
    const r = withLayout(r0, id, { entryLayout: "company-first" });
    const markup = html(r);
    expectInOrder(htmlText(markup), [exp.organization, exp.location!, exp.role, "Internship", "2025"]);
    expect(markup).toMatch(new RegExp(`font-style:italic[^>]*>${exp.role}`));
    const pages = await pdfLines(r);
    const company = lineWith(pages, exp.organization)!;
    expect(company.text).toContain(exp.location!);
    expect(company.text).not.toContain(exp.role);
    const role = lineWith(pages, exp.role)!;
    expect(role.y).toBeLessThan(company.y);
    expect(role.text).toMatch(/20\d\d/);
    // Role-first (the default): "Role — Company" on the title row.
    expect(lineWith(await pdfLines(withLayout(r0, id, { entryLayout: "role-first" })), exp.role)!.text).toContain(`${exp.role} — ${exp.organization}`);
  }, 30_000);

  it("date position: inline after the title, or right-aligned", async () => {
    const inline = withLayout(r0, id, { entryLayout: "role-first", datePosition: "inline" });
    const line = lineWith(await pdfLines(inline), exp.role)!;
    expect(htmlText(html(inline))).toMatch(new RegExp(`${exp.organization} · \\w+ 20\\d\\d`));
    expect(line.text).toMatch(new RegExp(`${exp.organization} · \\w+ 20\\d\\d`));
    const spec = getResumeSpec(inline);
    const right = lineWith(await pdfLines(withLayout(r0, id, { entryLayout: "role-first", datePosition: "right" })), exp.role)!;
    expect(right.right).toBeCloseTo(595.28 - spec.page.paddingX, 0);
    expect(line.right).toBeLessThan(595.28 - spec.page.paddingX - 20);
  }, 30_000);

  it("project tech: inline in italics after the name, or on its own line", async () => {
    const tech = proj.techStack.join(", ");
    const inline = withLayout(r0, id, { projectTech: "inline" });
    expect(htmlText(html(inline))).toContain(`${proj.name} | ${tech}`);
    expect(htmlText(html(inline))).not.toContain("Tech:");
    expect(html(inline)).toMatch(/data-target="projects:[^"]+:techStack"[^>]*font-style:italic/);
    expect(lineWith(await pdfLines(inline), proj.name)!.text).toContain(`${proj.name} | ${tech}`);
    expect(pdfText(await pdfLines(withLayout(r0, id, { projectTech: "line" })))).toContain(`Tech: ${tech}`);
  }, 30_000);

  it("project organization: right-aligned on the title row, or in the title", async () => {
    const base = withLayout(r0, id, { projectOrg: "right" });
    const r: Resume = { ...base, projects: [{ ...proj, organization: "Example Labs" }] };
    expect(htmlText(html(r))).not.toContain(`${proj.name} · Example Labs`);
    const line = lineWith(await pdfLines(r), proj.name)!;
    expect(line.text).toMatch(new RegExp(`^${proj.name}.*Example Labs`));
    const title: Resume = { ...withLayout(r0, id, { projectOrg: "title" }), projects: [{ ...proj, organization: "Example Labs" }] };
    expect(lineWith(await pdfLines(title), proj.name)!.text).toContain(`${proj.name} · Example Labs`);
  }, 30_000);

  it("skills: categorized rows or one list", async () => {
    const all = r0.skills.flatMap((g) => g.skills).join(", ");
    const list = withLayout(r0, id, { skillsLayout: "list" });
    expect(htmlText(html(list))).toContain(all);
    for (const g of r0.skills) expect(htmlText(html(list))).not.toContain(`${g.category}:`);
    expect(pdfText(await pdfLines(list))).toContain(all);
    const rows = withLayout(r0, id, { skillsLayout: "rows" });
    for (const g of r0.skills) expect(pdfText(await pdfLines(rows))).toContain(`${g.category}: ${g.skills.join(", ")}`);
  }, 30_000);
});

/** Every option away from the default at once. */
const EVERYTHING: ResumeLayout = Object.freeze<ResumeLayout>({
  v: 1,
  contactSeparator: "dot",
  contactOrder: ["phone", "email", "links", "location"],
  headingCase: "title",
  headingWeight: "semibold",
  headingColor: "black",
  headingRule: true,
  sectionTitles: { skills: "Technical Skills", experience: "Internships" },
  entryLayout: "company-first",
  projectTech: "inline",
  projectOrg: "right",
  skillsLayout: "list",
  datePosition: "inline",
});

describe.each(TEMPLATE_IDS)("%s: every option at once", (id) => {
  it("the preview and the PDF show the same content in the same order", async () => {
    const r = withLayout(twoPageResume, id, EVERYTHING);
    const order = [
      r.personal.fullName,
      "Education",
      r.education[0]!.institution,
      "Internships",
      r.experience[0]!.organization,
      r.experience[0]!.role,
      r.experience[1]!.organization,
      "Projects",
      r.projects[0]!.name,
      "Technical Skills",
    ];
    expectInOrder(htmlText(html(r)), order);
    expectInOrder(pdfText(await pdfLines(r)), order);
  }, 30_000);

  it("counts the same blocks in both renderers and keeps every line inside the margins", async () => {
    const r = withLayout(threePageResume, id, EVERYTHING);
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

  it("keeps the ATS rules: single column, standard order, heading spacing ≤ 8%", () => {
    const spec = getResumeSpec(withLayout(r0, id, EVERYTHING, { headingSize: 130 }));
    expect(spec.heading.letterSpacing / spec.heading.size).toBeLessThanOrEqual(0.08);
    expect(html(withLayout(r0, id, EVERYTHING))).not.toMatch(/<table|display:grid|column-count/);
  });
});

describe("fit to one page with layout options", () => {
  it("keeps the layout, changes style only, and never goes below the floors", async () => {
    const r = withLayout(twoPageResume, "classic", EVERYTHING);
    const spec = getResumeSpec(r);
    const result = await fitToOnePage(spec, r.meta.style, async (style) => (await renderResumePdfChecked({ ...r, meta: { ...r.meta, style } })).pages === 1);
    // The two-page fixture is too long for one page: nothing changes, the layout is untouched.
    expect(result.kind).toBe("too-long");
    const tight = getResumeSpec(withLayout(r0, "compact", EVERYTHING, { bodySize: 90, lineSpacing: 90 }));
    expect(tight.font.body).toBeGreaterThanOrEqual(MIN_BODY_PT);
    expect(tight.font.lineHeight).toBeGreaterThanOrEqual(MIN_LINE_HEIGHT);
  }, 120_000);

  it("a resume that just spills over fits by style, with its layout kept", async () => {
    const r = withLayout(r0, "classic", { ...EVERYTHING, contactOrder: undefined });
    let long: Resume = r;
    for (let i = 0; i < 30 && (await renderResumePdfChecked(long)).pages === 1; i++) {
      long = { ...long, experience: long.experience.map((e, j) => (j === 0 ? { ...e, bullets: [...e.bullets, `Extra detail ${i} about the internship work.`].slice(0, 8) } : e)), achievements: [...long.achievements, { id: `a${i}`, title: `Example award ${i}` }] };
    }
    expect((await renderResumePdfChecked(long)).pages).toBe(2);
    const result = await fitToOnePage(getResumeSpec(long), long.meta.style, async (style) => (await renderResumePdfChecked({ ...long, meta: { ...long.meta, style } })).pages === 1);
    expect(result.kind).toBe("fits");
    if (result.kind === "fits") expect(result.style.layout).toEqual(long.meta.style!.layout);
  }, 120_000);
});
