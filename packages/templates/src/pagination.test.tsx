import { SECTION_TITLE, TEMPLATE_IDS, orderedSections, type Resume, type TemplateId } from "@resumora/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { getDocumentProxy } from "unpdf";
import { describe, expect, it } from "vitest";
import { A4_HEIGHT_PT } from "./spec";
import {
  MAX_PAGE_BREAKS,
  ResumeTemplate,
  formatPageBreaks,
  getTemplateSpec,
  pageCapacity,
  paginate,
  parsePageBreaks,
} from "./index";
import { splitPages } from "./document";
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
      const at = html.indexOf(`>${SECTION_TITLE[key]}</h3>`);
      expect(at, key).toBeGreaterThan(0);
      const owner = blocks.filter((x) => x.at < at).at(-1)!;
      const next = blocks.find((x) => x.at > at);
      const text = html
        .slice(tagStart(owner.at), next ? tagStart(next.at) : html.length)
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      // The heading's block holds more than the heading: the start of the section's content.
      expect(text.startsWith(SECTION_TITLE[key]), key).toBe(true);
      expect(text.length, `${key}: "${text}"`).toBeGreaterThan(SECTION_TITLE[key].length + 3);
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
      const title = "institution" in entry ? entry.institution : "organization" in entry ? entry.organization : entry.name;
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

    const headings = new Set(orderedSections(r).map((k) => SECTION_TITLE[k].toUpperCase()));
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
      const title = "role" in entry && "organization" in entry ? entry.organization : entry.name;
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
      const headings = new Set(orderedSections(r).map((k) => SECTION_TITLE[k].toUpperCase()));
      pages.forEach((lines, i) =>
        expect(headings.has(lines.at(-1)!.text.toUpperCase()), `summary ${chars}: page ${i + 1} ends with "${lines.at(-1)!.text}"`).toBe(
          false,
        ),
      );
      for (const entry of [...r.experience, ...r.projects]) {
        const title = "organization" in entry ? entry.organization : entry.name;
        const titlePage = pageOf(pages, title);
        expect(pages[titlePage]!.some((l) => l.text.includes(entry.bullets[0]!.slice(0, 40))), `summary ${chars}: ${title}`).toBe(true);
      }
    }
  });

  it("follows the preview's breaks: each page starts with the block the preview put there", async () => {
    const r = withTemplate(twoPageResume, id);
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    // Break before the Projects heading's block.
    const projectsAt = html.indexOf(">Projects</h3>");
    const projectsBlock = htmlBlocks(r).filter((x) => x.at < projectsAt).at(-1)!.index;
    const pages = await pdfPages(await renderResumePdf(r, { breaks: [projectsBlock] }));
    expect(pages).toHaveLength(2);
    expect(pages[1]![0]!.text).toBe("PROJECTS");
    expect(pageOf(pages, r.experience.at(-1)!.bullets.at(-1)!.slice(0, 40))).toBe(0);
  });

  it("ignores breaks that don't fit this resume", async () => {
    const r = withTemplate(onePageResume, id);
    const pages = await pdfPages(await renderResumePdf(r, { breaks: [10_000] }));
    expect(pages).toHaveLength(1);
  });
});
