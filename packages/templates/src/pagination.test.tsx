import { SECTION_TITLE, TEMPLATE_IDS, orderedSections, type Resume, type TemplateId } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it, vi } from "vitest";
import { A4_HEIGHT_PT } from "./spec";
import {
  MAX_PAGE_BREAKS,
  ResumeTemplate,
  countResumeBlocks,
  formatPageBreaks,
  getTemplateSpec,
  pageCapacity,
  paginate,
  parsePageBreaks,
} from "./index";
import { blockCount, splitPages } from "./document";
import { PDF_PRIMITIVES } from "./pdf";
import { getResumeSpec } from "./templates";
import { renderResumePdf } from "./pdf";
import { onePageResume, threePageResume, twoPageResume } from "./test-fixtures";

const withTemplate = (r: Resume, templateId: TemplateId): Resume => ({ ...r, meta: { ...r.meta, templateId } });

type Line = { text: string; y: number };

/** Each PDF page as text lines (top to bottom), with baselines in pt from the page bottom. */
async function pdfPages(pdf: Buffer): Promise<Line[][]> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const pages: Line[][] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const items = (await (await doc.getPage(i)).getTextContent()).items as { str: string; transform: number[] }[];
    const byY = new Map<number, string[]>();
    for (const item of items) {
      if (!item.str.trim()) continue;
      const y = Math.round(item.transform[5]! * 10) / 10;
      byY.set(y, [...(byY.get(y) ?? []), item.str]);
    }
    pages.push(
      [...byY.entries()].sort((a, b) => b[0] - a[0]).map(([y, parts]) => ({ y, text: parts.join(" ").replace(/\s+/g, " ").trim() })),
    );
  }
  return pages;
}

const pageOf = (pages: Line[][], needle: string) => pages.findIndex((lines) => lines.some((l) => l.text.includes(needle)));

/** Block indexes of the flowing HTML, with the text each block starts with. */
function htmlBlocks(r: Resume) {
  const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
  return [...html.matchAll(/data-block="(\d+)" data-gap="([\d.-]+)"/g)].map((m) => ({ index: Number(m[1]), gap: Number(m[2]), at: m.index! }));
}

describe("paginate", () => {
  const b = (height: number, gap = 0) => ({ gap, height });

  it("keeps everything on one page when it fits", () => {
    expect(paginate([b(100), b(100, 10), b(100, 10)], 330)).toEqual([]);
    expect(paginate([], 100)).toEqual([]);
  });

  it("starts a new page at the first block that would end below the capacity", () => {
    expect(paginate([b(100), b(100, 10), b(100, 10), b(50, 10)], 300)).toEqual([2]);
  });

  it("a block that starts a page keeps its gap (as react-pdf keeps a moved block's top margin)", () => {
    // Page 2: 20 + 100 = 120, then 20 + 100 = 240 > 200 → page 3.
    expect(paginate([b(150), b(100, 20), b(100, 20)], 200)).toEqual([1, 2]);
  });

  it("gives a block taller than a page its own page, and never makes an empty page", () => {
    expect(paginate([b(500)], 300)).toEqual([]);
    expect(paginate([b(100), b(500, 10), b(50, 10)], 300)).toEqual([1, 2]);
  });

  it("allows a block to end exactly at the capacity", () => {
    expect(paginate([b(100), b(200)], 300)).toEqual([]);
  });
});

describe("page breaks in a download URL", () => {
  it("round-trips and rejects anything but increasing positive whole numbers", () => {
    expect(parsePageBreaks(formatPageBreaks([14, 31]))).toEqual([14, 31]);
    for (const bad of [null, undefined, "", "0", "3,3", "5,2", "1,,2", "-1", "1.5", "a", "1, 2", "12345"]) {
      expect(parsePageBreaks(bad), String(bad)).toBeUndefined();
    }
    const many = Array.from({ length: MAX_PAGE_BREAKS + 1 }, (_, i) => i + 1).join(",");
    expect(parsePageBreaks(many)).toBeUndefined();
  });

  it("splitPages ignores breaks that don't fit the document", () => {
    expect(splitPages(10, [4, 7])).toEqual([
      [0, 4],
      [4, 7],
      [7, 10],
    ]);
    for (const bad of [[0], [10], [5, 5], [6, 3], [2.5]]) expect(splitPages(10, bad)).toEqual([[0, 10]]);
    expect(splitPages(10, undefined)).toEqual([[0, 10]]);
  });
});

describe("page capacity", () => {
  it("is the A4 height minus both margins and one line of slack", () => {
    for (const id of TEMPLATE_IDS) {
      const spec = getTemplateSpec(id);
      expect(pageCapacity(spec)).toBeCloseTo(A4_HEIGHT_PT - 2 * spec.page.paddingY - spec.font.body * spec.font.lineHeight);
    }
  });
});

describe.each(TEMPLATE_IDS)("%s template: blocks (HTML)", (id) => {
  const r = withTemplate(twoPageResume, id);

  it("countResumeBlocks matches the rendered blocks and the PDF's count", () => {
    for (const resume of [onePageResume, twoPageResume, threePageResume].map((x) => withTemplate(x, id))) {
      const n = countResumeBlocks(resume);
      expect(n).toBe(htmlBlocks(resume).length);
      expect(n).toBe(blockCount({ resume, spec: getResumeSpec(resume), p: PDF_PRIMITIVES }));
    }
  });

  it("numbers every block once, in reading order, with a gap", () => {
    const blocks = htmlBlocks(r);
    expect(blocks.map((x) => x.index)).toEqual(blocks.map((_, i) => i));
    expect(blocks.every((x) => Number.isFinite(x.gap))).toBe(true);
  });

  it("draws each section heading inside the block that follows it", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    const blocks = htmlBlocks(r);
    const tagStart = (at: number) => html.lastIndexOf("<", at);
    for (const key of orderedSections(r)) {
      const at = html.indexOf(`>${(getTemplateSpec(id).titles?.[key] ?? SECTION_TITLE[key])}</h3>`);
      expect(at, key).toBeGreaterThan(0);
      const owner = blocks.filter((x) => x.at < at).at(-1)!;
      const next = blocks.find((x) => x.at > at);
      const text = html
        .slice(tagStart(owner.at), next ? tagStart(next.at) : html.length)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      // The heading's block holds more than the heading: the start of the section's content.
      expect(text.startsWith((getTemplateSpec(id).titles?.[key] ?? SECTION_TITLE[key])), key).toBe(true);
      expect(text.length, `${key}: "${text}"`).toBeGreaterThan((getTemplateSpec(id).titles?.[key] ?? SECTION_TITLE[key]).length + 3);
    }
  });

  it("keeps each entry's title and date line in one block with its first bullet", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    const starts = htmlBlocks(r).map((x) => html.lastIndexOf("<", x.at));
    const blockText = (at: number) => {
      const i = starts.filter((s) => s < at).length - 1;
      return html.slice(starts[i]!, starts[i + 1] ?? html.length).replace(/<[^>]+>/g, " ");
    };
    for (const entry of [...r.education, ...r.experience, ...r.projects]) {
      const bullets = "highlights" in entry ? entry.highlights : entry.bullets;
      if (bullets.length === 0) continue;
      const title = "institution" in entry ? entry.institution : "type" in entry ? entry.organization : entry.name;
      expect(blockText(html.indexOf(title)), title).toContain(bullets[0]!.replace(/&/g, "&amp;"));
    }
  });

  it("with breaks: one A4 page per part, every block exactly once and in order", () => {
    const count = htmlBlocks(r).length;
    const breaks = [Math.floor(count / 3), Math.floor((2 * count) / 3)];
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded breaks={breaks} />);
    expect([...html.matchAll(/<article[^>]*data-page="(\d)"/g)].map((m) => m[1])).toEqual(["1", "2", "3"]);
    expect([...html.matchAll(/data-block="(\d+)"/g)].map((m) => Number(m[1]))).toEqual([...Array(count).keys()]);
    const second = renderToStaticMarkup(<ResumeTemplate resume={r} embedded breaks={breaks} page={1} />);
    expect([...second.matchAll(/data-block="(\d+)"/g)].map((m) => Number(m[1]))).toEqual(
      [...Array(count).keys()].slice(breaks[0], breaks[1]),
    );
  });
});

describe.each(TEMPLATE_IDS)("%s template: multi-page PDF", (id) => {
  const spec = getTemplateSpec(id);
  const cases = [
    { name: "one-page", resume: onePageResume, pages: 1 },
    { name: "two-page", resume: twoPageResume, pages: 2 },
    { name: "three-page", resume: threePageResume, pages: 3 },
  ] as const;

  it.each(cases)("$name resume: $pages page(s), breaking by the rules", async ({ resume, pages: expected }) => {
    const r = withTemplate(resume, id);
    const pages = await pdfPages(await renderResumePdf(r));
    expect(pages).toHaveLength(expected);

    const headings = new Set(orderedSections(r).map((k) => (getTemplateSpec(id).titles?.[k] ?? SECTION_TITLE[k]).toUpperCase()));
    pages.forEach((lines, i) => {
      // A section heading never ends a page.
      expect(headings.has(lines.at(-1)!.text.toUpperCase()), `page ${i + 1} ends with "${lines.at(-1)!.text}"`).toBe(false);
      // Margins on every page: no text in the top or bottom margin.
      for (const line of lines) {
        expect(line.y, `page ${i + 1}: "${line.text}"`).toBeGreaterThanOrEqual(spec.page.paddingY);
        expect(line.y, `page ${i + 1}: "${line.text}"`).toBeLessThanOrEqual(A4_HEIGHT_PT - spec.page.paddingY);
      }
    });

    // An entry's title and date line always shares its page with its first bullet.
    for (const entry of [...r.experience, ...r.projects]) {
      if (entry.bullets.length === 0) continue;
      const title = "type" in entry ? entry.organization : entry.name;
      const first = entry.bullets[0]!.slice(0, 40);
      const titlePage = pageOf(pages, title);
      expect(titlePage, title).toBeGreaterThanOrEqual(0);
      expect(pages[titlePage]!.some((l) => l.text.includes(first)), `${title}: first bullet on its page`).toBe(true);
    }

    // No text squeezed on top of other text (a react-pdf quirk the layout works around).
    pages.forEach((lines, i) => {
      const bullets = lines.filter((l) => l.text.startsWith(spec.bullet));
      bullets.slice(1).forEach((l, j) =>
        expect(bullets[j]!.y - l.y, `page ${i + 1}: "${l.text.slice(0, 40)}" overlaps the bullet above`).toBeGreaterThan(4),
      );
    });

    // Nothing lost: every bullet appears.
    const all = pages.flat().map((l) => l.text).join("\n");
    for (const entry of [...r.experience, ...r.projects]) {
      for (const bullet of entry.bullets) expect(all.split(bullet.slice(0, 50)).length - 1, bullet).toBeGreaterThanOrEqual(1);
    }
  });

  // Sweeps the content height so section headings land at every position near
  // a page bottom: none may end a page, and every entry keeps its first bullet.
  it("never ends a page with a heading, whatever the content height", async () => {
    const words = "Final-year student who builds web apps and APIs, writes tests and documents the work for the team. ".repeat(6);
    for (let chars = 0; chars <= 575; chars += 25) {
      const summary = chars === 0 ? undefined : words.slice(0, chars).trim();
      const r = withTemplate({ ...twoPageResume, summary }, id);
      const pages = await pdfPages(await renderResumePdf(r));
      const headings = new Set(orderedSections(r).map((k) => (getTemplateSpec(id).titles?.[k] ?? SECTION_TITLE[k]).toUpperCase()));
      pages.forEach((lines, i) =>
        expect(headings.has(lines.at(-1)!.text.toUpperCase()), `summary ${chars}: page ${i + 1} ends with "${lines.at(-1)!.text}"`).toBe(
          false,
        ),
      );
      for (const entry of [...r.experience, ...r.projects]) {
        const title = "type" in entry ? entry.organization : entry.name;
        const titlePage = pageOf(pages, title);
        expect(pages[titlePage]!.some((l) => l.text.includes(entry.bullets[0]!.slice(0, 40))), `summary ${chars}: ${title}`).toBe(true);
      }
    }
    // 24 PDF renders (the first also registers the font): ~5 s locally, over Vitest's 5 s default.
  }, 30_000);

  it("follows the preview's breaks: each page starts with the block the preview put there", async () => {
    const r = withTemplate(twoPageResume, id);
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    // Break before the Projects heading's block.
    const projectsAt = html.indexOf(">Projects</h3>");
    const projectsBlock = htmlBlocks(r).filter((x) => x.at < projectsAt).at(-1)!.index;
    const breaks = [projectsBlock];
    const preview = renderToStaticMarkup(<ResumeTemplate resume={r} embedded breaks={breaks} />);
    const articles = preview.match(/<article\b[^>]*>.*?<\/article>/gs) ?? [];
    expect(articles).toHaveLength(2);
    const pages = await pdfPages(await renderResumePdf(r, { breaks }));
    expect(pages).toHaveLength(articles.length);
    articles.forEach((article, index) => {
      const firstLine = article.match(/<(?:p|h3)\b[^>]*>([^<]+)/)?.[1];
      expect(firstLine).toBeTruthy();
      expect(pages[index]![0]!.text.toLowerCase()).toBe(firstLine?.toLowerCase());
    });
    expect(pages[1]![0]!.text).toBe(spec.heading.case === "upper" ? "PROJECTS" : "Projects");
    expect(pageOf(pages, r.experience.at(-1)!.bullets.at(-1)!.slice(0, 40))).toBe(0);
  });

  it("ignores breaks that don't fit this resume, and breaks the pages itself", async () => {
    const one = withTemplate(onePageResume, id);
    expect(await pdfPages(await renderResumePdf(one, { breaks: [10_000] }))).toHaveLength(1);
    // Two-page resume: whatever bad breaks arrive, the PDF is its own 2-page flow.
    const r = withTemplate(twoPageResume, id);
    const natural = (await pdfPages(await renderResumePdf(r))).map((lines) => lines.map((l) => l.text));
    const count = htmlBlocks(r).length;
    for (const bad of [[0], [count], [count + 5], [12, 6], [6, 6], [6.5], [-3], [NaN]]) {
      const pages = (await pdfPages(await renderResumePdf(r, { breaks: bad }))).map((lines) => lines.map((l) => l.text));
      expect(pages, JSON.stringify(bad)).toEqual(natural);
    }
    // 10 PDF renders and text extractions: ~2 s alone, past Vitest's 5 s default when
    // `pnpm test` runs every package at once on a small machine.
  }, 30_000);
});

/**
 * Worst case: every field at its schema maximum, and lists the schema doesn't
 * cap (skill groups, languages) far longer than any real resume. No block may
 * be taller than a page: react-pdf would overflow it (it can't split an
 * unbreakable block), and the preview would draw past the page.
 */
describe("a block never outgrows a page", () => {
  const long = (n: number, word = "Example") => Array.from({ length: Math.ceil(n / (word.length + 1)) }, () => word).join(" ").slice(0, n);
  const worst = (templateId: TemplateId): Resume => ({
    ...twoPageResume,
    summary: long(600),
    skills: Array.from({ length: 14 }, (_, g) => ({
      id: `sk-${g}`,
      category: long(50, "Category"),
      skills: Array.from({ length: 25 }, (_, i) => `${long(36, "Skill")} ${g}-${i}`),
    })),
    languages: Array.from({ length: 200 }, (_, i) => ({ id: `lang-${i}`, name: `${long(34, "Language")} ${i}`, proficiency: "fluent" as const })),
    meta: { ...twoPageResume.meta, templateId },
  });

  it.each(TEMPLATE_IDS)("%s: maximal content splits across pages, inside the margins", async (id) => {
    const spec = getTemplateSpec(id);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const r = worst(id);
      const pages = await pdfPages(await renderResumePdf(r));
      // react-pdf warns when an unbreakable node is taller than the page.
      expect(warn.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("bigger than available page height"))).toEqual([]);
      expect(pages.length).toBeGreaterThan(2);
      pages.forEach((lines, i) =>
        lines.forEach((line) => {
          expect(line.y, `page ${i + 1}: "${line.text.slice(0, 30)}"`).toBeGreaterThanOrEqual(spec.page.paddingY);
          expect(line.y, `page ${i + 1}: "${line.text.slice(0, 30)}"`).toBeLessThanOrEqual(A4_HEIGHT_PT - spec.page.paddingY);
        }),
      );
      // Nothing cut off: the last skill and the last language are there.
      const all = pages.flat().map((l) => l.text).join(" ");
      expect(all).toContain("13-24");
      expect(all).toContain(" 199");
    } finally {
      warn.mockRestore();
    }
  });

  it("paginate gives an oversized block its own page and terminates", () => {
    expect(paginate([{ gap: 0, height: 50 }, { gap: 5, height: 5000 }, { gap: 5, height: 50 }], 700)).toEqual([1, 2]);
    expect(paginate([{ gap: 0, height: 5000 }, { gap: 0, height: 5000 }], 700)).toEqual([1]);
  });
});
