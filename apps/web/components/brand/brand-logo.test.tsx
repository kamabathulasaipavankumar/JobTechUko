import { readFileSync } from "node:fs";
import path from "node:path";
import { LOGO_ARTWORK_TAGLINE, PRODUCT_NAME } from "@jobtechuko/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BrandLogo } from "./brand-logo";

const render = (node: React.ReactElement) => renderToStaticMarkup(node);
const count = (html: string, needle: string) => html.split(needle).length - 1;
const imgs = (html: string) => html.match(/<img [^>]*>/g) ?? [];
const attr = (tag: string, name: string) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

describe("BrandLogo", () => {
  it("mark: the original icon file, decorative", () => {
    const html = render(<BrandLogo variant="mark" size="xl" />);
    expect(imgs(html)).toHaveLength(1);
    expect(html).toContain('src="/brand/icon.svg"');
    expect(html).toContain('alt=""');
  });

  it("wordmark: the official SVGs, light and dark, never the name as live text", () => {
    const html = render(<BrandLogo variant="wordmark" />);
    const [light, dark] = imgs(html);
    expect(attr(light!, "src")).toBe("/brand/logo-wordmark-light.svg");
    expect(attr(light!, "class")).toContain("dark:hidden");
    expect(attr(dark!, "src")).toBe("/brand/logo-wordmark-dark.svg");
    expect(attr(dark!, "class")).toContain("hidden dark:block");
    // The hidden dark file isn't downloaded until it's shown.
    expect(attr(dark!, "loading")).toBe("lazy");
    expect(attr(light!, "loading")).toBeUndefined();
    // The image is the only label: alt is the product name. No text is rendered.
    expect(attr(light!, "alt")).toBe(PRODUCT_NAME);
    expect(html.replace(/<[^>]+>/g, "")).toBe("");
  });

  it("full: the full SVGs, alt with the tagline", () => {
    const html = render(<BrandLogo variant="full" size="lg" />);
    const [light, dark] = imgs(html);
    expect(attr(light!, "src")).toBe("/brand/logo-full-light.svg");
    expect(attr(dark!, "src")).toBe("/brand/logo-full-dark.svg");
    expect(attr(light!, "alt")).toBe(`${PRODUCT_NAME} — ${LOGO_ARTWORK_TAGLINE}`);
    expect(count(html, "<img")).toBe(2);
    // Larger on the hero and sign-in pages: 56px artwork on phones, 64px from sm.
    expect(html).toContain("[--logo-h:56px] sm:[--logo-h:64px]");
  });

  it("as a link: the link has the accessible name, the images are decorative, 44px tap target", () => {
    const html = render(<BrandLogo href="/dashboard" size="header" label={`${PRODUCT_NAME} — Dashboard`} />);
    expect(html).toContain("<a ");
    expect(html).toContain('href="/dashboard"');
    expect(html).toContain(`aria-label="${PRODUCT_NAME} — Dashboard"`);
    expect(html).toContain("min-h-11");
    for (const img of imgs(html)) expect(attr(img, "alt")).toBe("");
  });

  it("header size: 24px tall on phones, 28px from sm", () => {
    const html = render(<BrandLogo href="/" size="header" />);
    expect(html).toContain("[--logo-h:24px] sm:[--logo-h:28px]");
  });

  it("reserves each file's aspect ratio (no layout shift): width/height match the viewBox", () => {
    const files = [
      ["mark", "icon.svg"],
      ["wordmark", "logo-wordmark-light.svg"],
      ["wordmark", "logo-wordmark-dark.svg"],
      ["full", "logo-full-light.svg"],
      ["full", "logo-full-dark.svg"],
    ] as const;
    for (const [variant, file] of files) {
      const svg = readFileSync(path.join(process.cwd(), "public/brand", file), "utf8");
      const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)![1]!.split(/\s+/).map(Number);
      const tag = imgs(render(<BrandLogo variant={variant} size="lg" />)).find((t) => attr(t, "src") === `/brand/${file}`)!;
      const ratio = Number(attr(tag, "width")) / Number(attr(tag, "height"));
      expect(Math.abs(ratio - vw! / vh!), `${file}`).toBeLessThan(0.02);
    }
  });

  it("trims the full logo's padding so the box is the artwork (icon height = --logo-h)", () => {
    const tag = imgs(render(<BrandLogo variant="full" size="lg" />))[0]!;
    const style = attr(tag, "style")!;
    // 360 units tall, 256 of them drawn: the image is 360/256 of the artwork height.
    expect(style).toContain(`height:calc(var(--logo-h) * ${360 / 256})`);
    expect(style).toContain(`calc(var(--logo-h) * ${-60 / 256})`);
  });
});
