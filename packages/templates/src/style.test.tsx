import {
  ACCENT_IDS,
  RESUME_FONT_IDS,
  SECTION_TITLE,
  STYLE_LIMITS,
  TEMPLATE_IDS,
  orderedSections,
  type Resume,
  type ResumeStyle,
  type TemplateId,
} from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { fontFaceCss, getResumeFont } from "./fonts";
import { ACCENT_COLORS, ResumeTemplate, getResumeSpec, getTemplateSpec, layoutKey, resolveSpec } from "./index";
import { pdfPageCount, registeredResumeFonts, renderResumePdf, renderResumePdfChecked } from "./pdf";
import { A4_HEIGHT_PT } from "./spec";
import { MIN_BODY_PT, MIN_LINE_HEIGHT } from "./style";
import { onePageResume, threePageResume, twoPageResume } from "./test-fixtures";

const styled = (r: Resume, templateId: TemplateId, style?: ResumeStyle): Resume => ({ ...r, meta: { ...r.meta, templateId, style } });

type Item = { text: string; x: number; y: number; size: number; font: string };

/** Every text item of every PDF page: position (pt from bottom-left), font size and font name. */
async function pdfItems(pdf: Buffer): Promise<Item[][]> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const pages: Item[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const items = content.items as { str: string; transform: number[]; fontName: string }[];
    pages.push(
      items
        .filter((it) => it.str.trim())
        .map((it) => ({
          text: it.str,
          x: it.transform[4]!,
          y: it.transform[5]!,
          size: Math.abs(it.transform[3]!),
          font: (content.styles as Record<string, { fontFamily: string }>)[it.fontName]?.fontFamily ?? "",
        })),
    );
  }
  return pages;
}

/** Each page's text lines, top to bottom. */
const lines = (pages: Item[][]) =>
  pages.map((items) => {
    const byY = new Map<number, string[]>();
    for (const it of items) {
      const y = Math.round(it.y * 10) / 10;
      byY.set(y, [...(byY.get(y) ?? []), it.text]);
    }
    return [...byY.entries()].sort((a, b) => b[0] - a[0]).map(([y, parts]) => ({ y, text: parts.join(" ").replace(/\s+/g, " ").trim() }));
  });

const MIN_STYLE: ResumeStyle = Object.freeze({
  bodySize: STYLE_LIMITS.bodySize.min,
  headingSize: STYLE_LIMITS.headingSize.min,
  lineSpacing: STYLE_LIMITS.lineSpacing.min,
  sectionSpacing: STYLE_LIMITS.sectionSpacing.min,
  marginX: STYLE_LIMITS.margin.min,
  marginY: STYLE_LIMITS.margin.min,
});
const MAX_STYLE: ResumeStyle = Object.freeze({
  bodySize: STYLE_LIMITS.bodySize.max,
  headingSize: STYLE_LIMITS.headingSize.max,
  lineSpacing: STYLE_LIMITS.lineSpacing.max,
  sectionSpacing: STYLE_LIMITS.sectionSpacing.max,
  marginX: STYLE_LIMITS.margin.max,
  marginY: STYLE_LIMITS.margin.max,
});

// First in the file: registration is per process, and lazy.
describe("PDF fonts are registered lazily", () => {
  it("registers only the fonts a rendered resume uses", async () => {
    expect(registeredResumeFonts()).toEqual([]);
    await renderResumePdf(styled(onePageResume, "classic", { font: "arimo" }));
    expect(registeredResumeFonts()).toEqual(["arimo"]);
    await renderResumePdf(styled(onePageResume, "classic"));
    expect(registeredResumeFonts().sort()).toEqual(["arimo", "plus-jakarta-sans"]);
  });
});

describe("resolveSpec", () => {
  it("returns the template's own spec for no style or an empty one", () => {
    const base = getTemplateSpec("classic");
    expect(resolveSpec(base, undefined)).toBe(base);
    expect(resolveSpec(base, {})).toBe(base);
  });

  it.each(TEMPLATE_IDS)("%s: keeps the floors and the ATS letter-spacing rule at every extreme", (id) => {
    const base = getTemplateSpec(id);
    for (const style of [MIN_STYLE, MAX_STYLE]) {
      const spec = resolveSpec(base, style);
      expect(spec.font.body).toBeGreaterThanOrEqual(MIN_BODY_PT);
      expect(spec.font.meta).toBeGreaterThanOrEqual(Math.min(base.font.meta, MIN_BODY_PT));
      expect(spec.font.lineHeight).toBeGreaterThanOrEqual(MIN_LINE_HEIGHT);
      expect(spec.heading.letterSpacing).toBeLessThanOrEqual(spec.heading.size * 0.08);
      expect(Object.isFrozen(spec)).toBe(true);
    }
  });

  it("scales sizes, spacing and margins", () => {
    const base = getTemplateSpec("classic");
    const spec = resolveSpec(base, { bodySize: 120, headingSize: 110, lineSpacing: 110, sectionSpacing: 150, marginX: 0.75, marginY: 0.5 });
    expect(spec.font.body).toBeCloseTo(base.font.body * 1.2);
    expect(spec.heading.size).toBeCloseTo(base.heading.size * 1.1);
    expect(spec.header.nameSize).toBeCloseTo(base.header.nameSize * 1.1);
    expect(spec.font.lineHeight).toBeCloseTo(base.font.lineHeight * 1.1);
    expect(spec.gap.section).toBeCloseTo(base.gap.section * 1.5);
    expect(spec.gap.line).toBe(base.gap.line);
    expect(spec.page).toEqual({ paddingX: 54, paddingY: 36 });
  });

  it("never goes below 8pt: Compact's 8pt body stays 8pt at 90%", () => {
    expect(resolveSpec(getTemplateSpec("compact"), { bodySize: 90 }).font.body).toBe(8);
  });

  it("colours headings, rules, links and Modern's band with the accent; body text stays dark", () => {
    for (const id of TEMPLATE_IDS) {
      const base = getTemplateSpec(id);
      const spec = resolveSpec(base, { accent: "maroon" });
      expect(spec.paper.accent).toBe(ACCENT_COLORS.maroon.color);
      expect(spec.paper.rule).toBe(ACCENT_COLORS.maroon.color);
      expect(spec.paper.ink).toBe(base.paper.ink);
      expect(spec.paper.muted).toBe(base.paper.muted);
      if (base.paper.band) expect(spec.paper.band).toBe(ACCENT_COLORS.maroon.color);
    }
  });

  it("offers a black / dark grey accent", () => {
    expect(ACCENT_IDS).toContain("charcoal");
    expect(ACCENT_COLORS.charcoal.color).toBe("#27272a");
  });
});

describe("HTML preview applies the style", () => {
  const r = styled(onePageResume, "classic", { accent: "teal", font: "tinos", dateFormat: "numeric" });
  const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);

  it("uses the chosen font and accent; body colour unchanged", () => {
    expect(html).toContain("font-family:&#x27;JobTechUko Tinos&#x27;, serif");
    expect(html).toMatch(/<h3[^>]*color:#0f766e/);
    expect(html).toMatch(/<article[^>]*color:#0f172a/);
  });

  it("prints dates in the chosen format", () => {
    expect(html).toMatch(/\d{2}\/20\d{2}/);
    expect(html).not.toMatch(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 20\d{2}/);
  });

  it("serves only the chosen font's faces, with 600 mapped to Bold where a font has no SemiBold", () => {
    expect(fontFaceCss("plus-jakarta-sans")).toBe("");
    const css = fontFaceCss("carlito");
    expect(css.match(/@font-face/g)).toHaveLength(4);
    expect(css).toContain("/resume-fonts/carlito/Carlito-Bold.ttf') format('truetype');font-weight:600");
    expect(fontFaceCss("arimo")).toContain("/resume-fonts/arimo/Arimo-SemiBold.woff2') format('woff2');font-weight:600");
  });

  it("a style change changes the layout key", () => {
    expect(layoutKey(r)).not.toBe(layoutKey(styled(onePageResume, "classic", { accent: "teal", font: "tinos" })));
  });
});

describe("header alignment", () => {
  /** The line on page 1 holding `text` (every run at its height): left edge and centre (pt). */
  async function line(pdf: Buffer, text: string) {
    const doc = await getDocumentProxy(new Uint8Array(pdf));
    const items = ((await (await doc.getPage(1)).getTextContent()).items as { str: string; transform: number[]; width: number }[]).filter(
      (i) => i.str.trim(),
    );
    const it = items.find((i) => i.str.includes(text) || text.startsWith(i.str.trim()));
    if (!it) throw new Error(`no text run for ${text}`);
    const row = items.filter((i) => Math.abs(i.transform[5]! - it.transform[5]!) < 0.5);
    const left = Math.min(...row.map((i) => i.transform[4]!));
    const right = Math.max(...row.map((i) => i.transform[4]! + i.width));
    return { left, centre: (left + right) / 2 };
  }
  const PAGE_CENTRE = 595.28 / 2;

  it("defaults to the template's own alignment and Reset (no style) clears it", () => {
    for (const id of TEMPLATE_IDS) {
      const align = getTemplateSpec(id).header.align;
      expect(getResumeSpec(styled(onePageResume, id, { headerAlign: "center" })).header.align).toBe("center");
      expect(getResumeSpec(styled(onePageResume, id, undefined)).header.align).toBe(align);
    }
  });

  it("is part of the layout key", () => {
    expect(layoutKey(styled(onePageResume, "classic", { headerAlign: "center" }))).not.toBe(layoutKey(styled(onePageResume, "classic", {})));
  });

  it.each(TEMPLATE_IDS)("%s: the preview centres name, headline and contact line", (id) => {
    const left = renderToStaticMarkup(<ResumeTemplate resume={styled(onePageResume, id, { headerAlign: "left" })} embedded />);
    const centre = renderToStaticMarkup(<ResumeTemplate resume={styled(onePageResume, id, { headerAlign: "center" })} embedded />);
    expect(left).not.toContain("text-align:center");
    expect(left).not.toContain("justify-content:center");
    expect(centre).toMatch(/data-target="personal::fullName"[^>]*text-align:center/);
    expect(centre).toMatch(/data-target="personal::headline"[^>]*text-align:center/);
    expect(centre.match(/justify-content:center/g)).toHaveLength(1);
  });

  it.each(TEMPLATE_IDS)("%s: the PDF puts the name, headline and contact line on the left or centred", async (id) => {
    const { fullName, headline, email } = onePageResume.personal;
    const leftPdf = await renderResumePdf(styled(onePageResume, id, { headerAlign: "left" }));
    const centrePdf = await renderResumePdf(styled(onePageResume, id, { headerAlign: "center" }));
    const margin = getResumeSpec(styled(onePageResume, id, { headerAlign: "left" })).page.paddingX;
    for (const text of [fullName, headline!, email]) {
      const l = await line(leftPdf, text);
      const c = await line(centrePdf, text);
      expect(l.left, text).toBeCloseTo(margin, 0);
      expect(c.left, text).toBeGreaterThan(l.left + 5);
      expect(Math.abs(c.centre - PAGE_CENTRE), text).toBeLessThan(2);
    }
  });
});

describe("the PDF honours each setting", () => {
  it.each(RESUME_FONT_IDS)("embeds %s (and no other resume font)", async (font) => {
    const pdf = await renderResumePdf(styled(onePageResume, "classic", { font }));
    const raw = pdf.toString("latin1");
    const names = (f: string) => getResumeFont(f).faces.map((x) => x.file.split("-")[0]!);
    expect(raw).toContain(`+${names(font)[0]}`);
    for (const other of RESUME_FONT_IDS.filter((f) => f !== font)) expect(raw, other).not.toContain(`+${names(other)[0]}-`);
  });

  it("puts all text inside the chosen margins", async () => {
    for (const margin of [STYLE_LIMITS.margin.min, STYLE_LIMITS.margin.max]) {
      const r = styled(twoPageResume, "classic", { marginX: margin, marginY: margin });
      const pages = await pdfItems(await renderResumePdf(r));
      const pt = margin * 72;
      for (const items of pages) {
        for (const it of items) {
          expect(it.x, it.text).toBeGreaterThanOrEqual(pt - 0.5);
          expect(it.y, it.text).toBeGreaterThanOrEqual(pt - 0.5);
          expect(it.y, it.text).toBeLessThanOrEqual(A4_HEIGHT_PT - pt);
        }
      }
      if (margin === STYLE_LIMITS.margin.min) expect(Math.min(...pages[0]!.map((i) => i.x))).toBeLessThan(36);
    }
  });

  it("sets body text in the chosen size and line spacing", async () => {
    for (const style of [MIN_STYLE, MAX_STYLE]) {
      const summary = "Final-year student who builds web apps and APIs, writes tests and documents the work for the team. ".repeat(4).trim();
      const r = styled({ ...onePageResume, summary }, "classic", style);
      const spec = getResumeSpec(r);
      const pages = await pdfItems(await renderResumePdf(r));
      const summaryStart = r.summary!.slice(0, 20);
      const first = pages[0]!.find((i) => i.text.startsWith(summaryStart))!;
      expect(first.size).toBeCloseTo(spec.font.body, 1);
      // Next summary line: one line pitch below.
      const below = pages[0]!.filter((i) => i.y < first.y - 0.5 && Math.abs(i.x - first.x) < 1).sort((a, b) => b.y - a.y)[0]!;
      expect(first.y - below.y).toBeCloseTo(spec.font.body * spec.font.lineHeight, 0);
    }
  });

  it("prints dates in the chosen format", async () => {
    const text = (await pdfItems(await renderResumePdf(styled(onePageResume, "classic", { dateFormat: "year" })))).flat().map((i) => i.text).join(" ");
    expect(text).not.toMatch(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 20\d{2}/);
    expect(text).toMatch(/20\d{2} – (20\d{2}|Present)/);
  });
});

describe.each(TEMPLATE_IDS)("%s: pagination with extreme settings", (id) => {
  it.each([
    { name: "smallest", style: MIN_STYLE },
    { name: "largest", style: MAX_STYLE },
  ])("$name settings: no heading ends a page, text inside the margins, nothing lost", async ({ style }) => {
    for (const resume of [onePageResume, twoPageResume, threePageResume]) {
      const r = styled(resume, id, style);
      const spec = getResumeSpec(r);
      const pages = lines(await pdfItems(await renderResumePdf(r)));
      const headings = new Set(orderedSections(r).map((k) => (getTemplateSpec(id).titles?.[k] ?? SECTION_TITLE[k]).toUpperCase()));
      pages.forEach((page, i) => {
        expect(headings.has(page.at(-1)!.text.toUpperCase()), `${r.personal.fullName} p${i + 1} ends with a heading`).toBe(false);
        for (const line of page) {
          expect(line.y).toBeGreaterThanOrEqual(spec.page.paddingY - 0.5);
          expect(line.y).toBeLessThanOrEqual(A4_HEIGHT_PT - spec.page.paddingY);
        }
      });
      const all = pages.flat().map((l) => l.text).join("\n");
      for (const entry of [...r.experience, ...r.projects]) for (const b of entry.bullets) expect(all).toContain(b.slice(0, 40));
    }
  });

  it("largest settings with maximal content: no block outgrows a page", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const long = (n: number, word: string) => Array.from({ length: n }, () => word).join(" ");
      const r = styled(
        {
          ...twoPageResume,
          summary: long(60, "Example").slice(0, 600),
          skills: Array.from({ length: 14 }, (_, g) => ({ id: `s${g}`, category: `Group ${g}`, skills: Array.from({ length: 25 }, (_, i) => `Skill ${g}-${i}`) })),
          languages: Array.from({ length: 200 }, (_, i) => ({ id: `l${i}`, name: `Language ${i}` })),
        },
        id,
        MAX_STYLE,
      );
      const pages = lines(await pdfItems(await renderResumePdf(r)));
      expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("bigger than available page height"))).toEqual([]);
      expect(pages.flat().map((l) => l.text).join(" ")).toContain("Language 199");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("overflow guard for breaks sent with a download", () => {
  it("counts pages like a PDF reader", async () => {
    for (const r of [onePageResume, twoPageResume, threePageResume]) {
      const pdf = await renderResumePdf(r);
      expect(pdfPageCount(pdf)).toBe((await getDocumentProxy(new Uint8Array(pdf))).numPages);
    }
  });

  const blockCount = (r: Resume) => [...renderToStaticMarkup(<ResumeTemplate resume={r} embedded />).matchAll(/data-block="/g)].length;

  it.each(TEMPLATE_IDS)("%s: breaks that cram too much onto page 1 are discarded for react-pdf's own breaking", async (id) => {
    const r = styled(twoPageResume, id);
    const count = blockCount(r);
    // Everything but the last block on page 1: far more than a page holds.
    const crammed = await renderResumePdfChecked(r, { breaks: [count - 1] });
    expect(crammed).toMatchObject({ layout: "natural", overflowed: true });
    const natural = await renderResumePdfChecked(r);
    expect(natural.layout).toBe("natural");
    expect(lines(await pdfItems(crammed.pdf)).map((p) => p.map((l) => l.text))).toEqual(
      lines(await pdfItems(natural.pdf)).map((p) => p.map((l) => l.text)),
    );
    expect(crammed.pages).toBe(natural.pages);
  });

  it.each(TEMPLATE_IDS)("%s: honours breaks that fit (a page can end early, never overflow)", async (id) => {
    const r = styled(twoPageResume, id);
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    // Start page 2 at the Projects heading's block: page 1 ends early, page 2 still fits.
    const at = html.indexOf(">Projects</h3>");
    const block = [...html.matchAll(/data-block="(\d+)"/g)].filter((m) => m.index! < at).at(-1)!;
    const result = await renderResumePdfChecked(r, { breaks: [Number(block[1])] });
    expect(result).toMatchObject({ layout: "breaks", overflowed: false, pages: 2 });
  });

  it("also discards breaks that leave too much for a later page", async () => {
    const r = styled(twoPageResume, "classic");
    // Page 2 from block 3 on: more than one page of content.
    expect(await renderResumePdfChecked(r, { breaks: [3] })).toMatchObject({ layout: "natural", overflowed: true, pages: 2 });
  });
});
