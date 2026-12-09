import { PRODUCT_NAME, PRODUCT_TAGLINE } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandLogo } from "./brand-logo";

const render = (node: React.ReactElement) => renderToStaticMarkup(node);
const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("BrandLogo", () => {
  it("mark: only the decorative icon, no name or tagline", () => {
    const html = render(<BrandLogo variant="mark" />);
    expect(html).toContain('src="/brand/icon.svg"');
    expect(html).toContain('alt=""');
    expect(html).not.toContain("JobTech");
    expect(html).not.toContain(PRODUCT_TAGLINE);
  });

  it("wordmark: icon + the name in two colours, read once by screen readers", () => {
    const html = render(<BrandLogo variant="wordmark" />);
    expect(html).toContain('<span class="text-foreground">JobTech</span><span class="text-brand-accent">Uko</span>');
    expect(html).toContain("font-extrabold");
    expect(html).toContain("leading-none");
    // The visible parts are aria-hidden; the whole name is screen-reader text.
    expect(html).toContain(`<span class="sr-only">${PRODUCT_NAME}</span>`);
    expect(html).not.toContain(PRODUCT_TAGLINE);
  });

  it("full: adds the tagline in muted text", () => {
    const html = render(<BrandLogo variant="full" size="lg" />);
    expect(html).toMatch(/class="[^"]*text-muted-foreground[^"]*"[^>]*>Your first job starts with an honest resume</);
    expect(count(html, "<img")).toBe(1);
  });

  it("as a link: named after the product, 44px tap target, no duplicate screen-reader text", () => {
    const html = render(<BrandLogo href="/dashboard" size="header" />);
    expect(html).toContain("<a ");
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain(`aria-label="${PRODUCT_NAME}"`);
    expect(html).toContain("min-h-11");
    expect(html).not.toContain("sr-only");
  });

  it("reserves the icon's box (no layout shift) at every size", () => {
    for (const [size, px] of [["header", 28], ["sm", 24], ["md", 28], ["lg", 40], ["xl", 48]] as const) {
      const html = render(<BrandLogo variant="mark" size={size} />);
      expect(html).toContain(`width="${px}"`);
      expect(html).toContain(`height="${px}"`);
    }
  });
});
