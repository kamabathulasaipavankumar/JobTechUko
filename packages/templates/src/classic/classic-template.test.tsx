import { ResumeSchema, orderedSections, sampleResume, type Resume } from "@resumora/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { estimatePages } from "../page";
import { ClassicTemplate } from "./classic-template";

const resume = ResumeSchema.parse(sampleResume);
const headings = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}[^>]*>([^<]+)</${tag}>`, "g"))].map((m) => m[1]);

describe("ClassicTemplate", () => {
  it("renders sections in meta.sectionOrder, skipping empty, duplicate and omitted ones", () => {
    const custom: Resume = {
      ...resume,
      summary: undefined,
      meta: { ...resume.meta, sectionOrder: ["projects", "summary", "education", "projects", "skills", "experience"] },
    };
    const html = renderToStaticMarkup(<ClassicTemplate resume={custom} />);
    expect(headings(html, "h2")).toEqual(["Projects", "Education", "Skills", "Experience"]);
  });

  it("standalone uses h1/h2; embedded keeps the host outline (no h1/h2)", () => {
    const standalone = renderToStaticMarkup(<ClassicTemplate resume={resume} />);
    expect(standalone).toMatch(/<h1[^>]*>Ananya Iyer<\/h1>/);
    const embedded = renderToStaticMarkup(<ClassicTemplate resume={resume} embedded />);
    expect(embedded).not.toMatch(/<h[12][ >]/);
    expect((embedded.match(/<h3/g) ?? []).length).toBe(orderedSections(resume).length);
  });

  it("standalone links are real anchors with readable text", () => {
    const html = renderToStaticMarkup(<ClassicTemplate resume={resume} />);
    expect(html).toContain('href="https://github.com/example"');
    expect(html).toContain(">github.com/example<");
    expect(html).toContain('href="mailto:ananya.iyer@example.com"');
  });

  // C2: links inside the editor preview must not navigate away.
  it("embedded renders links as plain text", () => {
    const html = renderToStaticMarkup(<ClassicTemplate resume={resume} embedded />);
    expect(html).not.toContain("<a ");
    expect(html).toContain("github.com/example");
  });

  // C4: identical URLs must not produce duplicate React keys.
  it("handles duplicate link URLs", () => {
    const dup: Resume = {
      ...resume,
      projects: [
        {
          ...resume.projects[0]!,
          links: [
            { label: "Demo", url: "https://x.dev" },
            { label: "Code", url: "https://x.dev" },
          ],
        },
      ],
    };
    const errors: unknown[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => errors.push(args);
    try {
      renderToStaticMarkup(<ClassicTemplate resume={dup} />);
    } finally {
      console.error = original;
    }
    expect(errors).toEqual([]);
  });

  it("formats Indian details and leaks no undefined/null text", () => {
    const html = renderToStaticMarkup(<ClassicTemplate resume={resume} />);
    expect(html).toContain("+91 98765 43210");
    expect(html).toContain("CBSE · 92.4%");
    expect(html).toContain("CGPA 8.6/10");
    expect(html).not.toMatch(/>[^<]*(undefined|null|NaN)[^<]*</);
  });
});

// C3: the page estimate must never claim "1.0 pages" when content overflows.
describe("estimatePages", () => {
  it("rounds up and flags overflow", () => {
    expect(estimatePages(1123)).toEqual({ overflows: false, pages: 1 });
    expect(estimatePages(1150)).toEqual({ overflows: true, pages: 1.1 });
    expect(estimatePages(2246)).toEqual({ overflows: true, pages: 2 });
  });
});
