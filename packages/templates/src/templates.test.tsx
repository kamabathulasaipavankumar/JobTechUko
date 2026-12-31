import { templateSectionOrder, ResumeSchema, SECTION_TITLE, experiencedResume, orderedSections, sampleResume, type Resume } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { extractLinks, extractText, getDocumentProxy } from "unpdf";
import { beforeAll, describe, expect, it } from "vitest";
import { getResumeFont, ResumeTemplate, TEMPLATES, TEMPLATE_IDS, getTemplatePaper, getTemplateSpec } from "./index";
import { renderResumePdf } from "./pdf";

const resume = ResumeSchema.parse(sampleResume);
const withTemplate = (r: Resume, templateId: Resume["meta"]["templateId"]): Resume => ({
  ...r,
  meta: { ...r.meta, templateId },
});
const headings = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, "g"))].map((m) => m[1]);
const squash = (s: string) => s.replace(/\s+/g, " ").trim();
const htmlText = (html: string) =>
  squash(html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/&quot;/g, '"'));

/** Titles a reader (or ATS) must find, in document order. */
function expectedSequence(r: Resume): string[] {
  const out = [r.personal.fullName];
  for (const key of orderedSections(r)) {
    out.push(getTemplateSpec(r.meta.templateId).titles?.[key] ?? SECTION_TITLE[key]);
    if (key === "education") out.push(...r.education.map((e) => e.institution));
    if (key === "experience") out.push(...r.experience.map((e) => e.role));
    if (key === "projects") out.push(...r.projects.map((p) => p.name));
  }
  return out;
}

/** Every item is found after the previous one (case-insensitive: PDF titles are uppercased glyphs). */
function expectInOrder(text: string, items: string[]) {
  const hay = text.toLowerCase();
  let from = 0;
  for (const item of items) {
    const at = hay.indexOf(item.toLowerCase(), from);
    expect(at, `"${item}" after position ${from}`).toBeGreaterThanOrEqual(0);
    from = at + item.length;
  }
}

describe("template registry", () => {
  it("has a spec for every TEMPLATE_ID, in picker order", () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual([...TEMPLATE_IDS]);
    for (const id of TEMPLATE_IDS) expect(getTemplateSpec(id).id).toBe(id);
    expect(getTemplateSpec("unknown").id).toBe("classic");
    expect(getTemplatePaper("modern").band).toBeDefined();
  });

  // Wider tracking makes PDF text extractors (and ATS parsers) read "S U M M A R Y".
  it("keeps heading letter-spacing at or below 8% of the font size (ATS)", () => {
    for (const t of TEMPLATES) expect(t.heading.letterSpacing / t.heading.size).toBeLessThanOrEqual(0.08);
  });

  it("specs and palettes are frozen (minifier rule)", () => {
    for (const t of TEMPLATES) {
      expect(Object.isFrozen(t)).toBe(true);
      expect(Object.isFrozen(t.paper)).toBe(true);
    }
  });
});

describe.each(TEMPLATE_IDS)("%s template (HTML)", (id) => {
  const r = withTemplate(resume, id);

  it("renders sections in meta.sectionOrder, skipping empty, duplicate and omitted ones", () => {
    const custom: Resume = {
      ...r,
      summary: undefined,
      meta: { ...r.meta, sectionOrder: ["projects", "summary", "education", "projects", "skills", "experience"] },
    };
    const html = renderToStaticMarkup(<ResumeTemplate resume={custom} />);
    expect(headings(html, "h2")).toEqual(["Projects", "Education", getTemplateSpec(id).titles?.skills ?? "Skills", getTemplateSpec(id).titles?.experience ?? "Experience"]);
    expect(html).toContain(`data-template="${id}"`);
  });

  it("marks every section, entry, editable field and bullet with data-target (editor highlights)", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    const targets = new Set([...html.matchAll(/data-target="([^"]+)"/g)].map((m) => m[1]));
    const exp = r.experience[0]!;
    const proj = r.projects[0]!;
    const expected = [
      "personal",
      "personal::fullName",
      "personal::email",
      "personal::links:0",
      ...orderedSections(r),
      `experience:${exp.id}`,
      `experience:${exp.id}:bullets`,
      `experience:${exp.id}:bullets:0`,
      `projects:${proj.id}`,
      `projects:${proj.id}:bullets:0`,
      `education:${r.education[0]!.id}`,
      `skills:${r.skills[0]!.id}:skills`,
    ];
    if (r.personal.headline) expected.push("personal::headline");
    if (r.personal.phone) expected.push("personal::phone");
    if (r.summary) expected.push("summary::summary");
    if (proj.description) expected.push(`projects:${proj.id}:description`);
    for (const key of expected) expect(targets, key).toContain(key);
  });

  it("templateId prop overrides meta.templateId", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={resume} templateId={id} />);
    expect(html).toContain(`data-template="${id}"`);
  });

  it("standalone uses h1/h2; embedded keeps the host outline (no h1/h2)", () => {
    const standalone = renderToStaticMarkup(<ResumeTemplate resume={r} />);
    expect(standalone).toMatch(/<h1[^>]*>Ananya Iyer<\/h1>/);
    const embedded = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    expect(embedded).not.toMatch(/<h[12][ >]/);
    expect((embedded.match(/<h3/g) ?? []).length).toBe(orderedSections(r).length);
  });

  it("standalone links are real anchors; embedded renders them as text (C2)", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} />);
    expect(html).toContain('href="https://github.com/example"');
    expect(html).toContain(">github.com/example<");
    expect(html).toContain('href="mailto:ananya.iyer@example.com"');
    const embedded = renderToStaticMarkup(<ResumeTemplate resume={r} embedded />);
    expect(embedded).not.toContain("<a ");
    expect(embedded).toContain("github.com/example");
  });

  // C4: identical URLs must not produce duplicate React keys.
  it("handles duplicate link URLs without React warnings", () => {
    const dup: Resume = {
      ...r,
      projects: [
        {
          ...r.projects[0]!,
          links: [
            { id: "l-demo", label: "Demo", url: "https://x.dev" },
            { id: "l-code", label: "Code", url: "https://x.dev" },
          ],
        },
      ],
    };
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      renderToStaticMarkup(<ResumeTemplate resume={dup} />);
    } finally {
      console.error = original;
    }
    expect(errors).toEqual([]);
  });

  it("formats Indian details and leaks no undefined/null text", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} />);
    expect(html).toContain("+91 98765 43210");
    expect(html).toContain("CBSE · 92.4%");
    expect(html).toContain("CGPA 8.6/10");
    expect(html).not.toMatch(/>[^<]*(undefined|null|NaN)[^<]*</);
  });

  it("uses only inline styles (no Tailwind classes) at A4 width", () => {
    const html = renderToStaticMarkup(<ResumeTemplate resume={r} />);
    expect(html).not.toContain("class=");
    expect(html).toContain("width:794px");
  });
});

describe.each(TEMPLATE_IDS)("%s template (PDF)", (id) => {
  const r = withTemplate(resume, id);
  r.meta.sectionOrder = templateSectionOrder(id);
  let pdf: Uint8Array;
  let text: string;

  beforeAll(async () => {
    pdf = new Uint8Array(await renderResumePdf(r));
    // unpdf/pdf.js may detach the buffer it's given, so pass copies.
    text = squash((await extractText(pdf.slice(), { mergePages: true })).text);
  }, 30_000);

  it("is a one-page A4 PDF with its own embedded font", async () => {
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    const doc = await getDocumentProxy(pdf.slice());
    expect(doc.numPages).toBe(1);
    const { width, height } = (await doc.getPage(1)).getViewport({ scale: 1 });
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(841.89, 1);
    const raw = new TextDecoder("latin1").decode(pdf);
    expect(raw).toContain("/FontFile2"); // embedded TrueType program
    expect(raw).toContain(getResumeFont(getTemplateSpec(id).font.family).faces[0]!.file.split("-")[0]!);
  });

  it("has selectable text an ATS can read: name, email and every section title", () => {
    expect(text).toContain(r.personal.fullName);
    expect(text).toContain(r.personal.email);
    for (const key of orderedSections(r)) expect(text.toLowerCase()).toContain((getTemplateSpec(id).titles?.[key] ?? SECTION_TITLE[key]).toLowerCase());
    expect(text).not.toMatch(/undefined|null|NaN/);
  });

  it("has clickable links (email, profile links)", async () => {
    const links = (await extractLinks(pdf.slice())).links.flat();
    expect(links).toContain("mailto:ananya.iyer@example.com");
    expect(links).toContain("https://github.com/example");
  });

  // One source of truth: the HTML preview and the PDF must show the same content in the same order.
  it("matches the HTML preview's content order (no drift)", () => {
    const html = htmlText(renderToStaticMarkup(<ResumeTemplate resume={r} />));
    const sequence = expectedSequence(r);
    expectInOrder(html, sequence);
    expectInOrder(text, sequence);
  });
});

describe.each(TEMPLATE_IDS)("%s template: a project's organization", (id) => {
  it('shows "Name · Organization" the same way in the HTML preview and the PDF', async () => {
    const base = withTemplate(resume, id);
    base.meta.style = { layout: { projectOrg: "title" } };
    const r: Resume = { ...base, projects: [{ ...base.projects[0]!, name: "PRSM Vision", organization: "Bluefern", role: undefined }] };
    const html = htmlText(renderToStaticMarkup(<ResumeTemplate resume={r} />));
    const pdf = new Uint8Array(await renderResumePdf(r));
    const text = squash((await extractText(pdf.slice(), { mergePages: true })).text);
    expect(html).toContain("PRSM Vision · Bluefern");
    expect(text).toContain("PRSM Vision · Bluefern");
    // Without one, the title is the name alone.
    const plain = htmlText(renderToStaticMarkup(<ResumeTemplate resume={{ ...r, projects: [{ ...r.projects[0]!, organization: undefined }] }} />));
    expect(plain).not.toContain("PRSM Vision ·");
  }, 30_000);
});

// The fictional experienced resume (Experienced thumbnails): work first in every preset, two jobs, no marks.
describe.each(TEMPLATE_IDS)("%s template: the experienced example", (id) => {
  it("renders the same content in the same order in HTML and PDF, on one page", async () => {
    const base = ResumeSchema.parse(experiencedResume);
    const r: Resume = { ...base, meta: { ...base.meta, templateId: id, sectionOrder: templateSectionOrder(id) } };
    const sequence = expectedSequence(r);
    expectInOrder(htmlText(renderToStaticMarkup(<ResumeTemplate resume={r} />)), sequence);
    const pdf = new Uint8Array(await renderResumePdf(r));
    expectInOrder(squash((await extractText(pdf.slice(), { mergePages: true })).text), sequence);
    expect((await getDocumentProxy(pdf.slice())).numPages).toBe(1);
  }, 30_000);
});

it("preserves a saved custom order in preview and extracted PDF text", async () => {
  const reordered = ResumeSchema.parse(JSON.parse(JSON.stringify({
    ...resume,
    meta: { ...resume.meta, sectionOrder: ["projects", ...resume.meta.sectionOrder.filter(key => key !== "projects")] },
  })));
  const titles = [resume.personal.fullName, SECTION_TITLE.projects, SECTION_TITLE.summary, SECTION_TITLE.education];
  expectInOrder(htmlText(renderToStaticMarkup(<ResumeTemplate resume={reordered} />)), titles);
  const bytes = new Uint8Array(await renderResumePdf(reordered));
  expectInOrder(squash((await extractText(bytes, { mergePages: true })).text), titles);
});

it("keeps student titles across presets while filling in unedited titles", () => {
  const r = withTemplate(resume, "professional");
  r.meta.style = { layout: { sectionTitles: { education: "Qualifications" } } };
  const markup = renderToStaticMarkup(<ResumeTemplate resume={r} />);
  expect(markup).toContain(">Qualifications</h2>");
  expect(markup).toContain(">Professional Experience</h2>");
  r.meta.style.layout!.sectionTitles!.experience = "Career";
  expect(renderToStaticMarkup(<ResumeTemplate resume={r} />)).toContain(">Career</h2>");
});
