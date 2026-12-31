import { LOGO_ARTWORK_TAGLINE, PRODUCT_NAME } from "@jobtechuko/shared/brand";
import Link from "next/link";
import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * The one logo (docs/design-system/MASTER.md, "Brand"). It renders the official files in
 * public/brand/, never the name retyped in a font:
 * - `mark`: icon.svg
 * - `wordmark`: logo-wordmark-{light,dark}.svg (icon + name, text as outlines)
 * - `full`: logo-full-{light,dark}.svg (icon + name + tagline, text as outlines)
 *
 * Light and dark are two <img>s switched by the `.dark` class, both with the file's
 * aspect ratio, so the box never moves. The dark file is `loading="lazy"`: while it is
 * `display: none` the browser doesn't fetch it.
 */
export type BrandLogoVariant = "mark" | "wordmark" | "full";

/**
 * Height of the artwork (the icon): `header` 24px on phones, 28px from `sm`; `sm` 24px;
 * `md` 28px; `lg` 40px (the `full` logo: 56px, 64px from `sm`, for the hero and sign-in
 * pages); `xl` 48px (dialogs, mark only).
 */
export type BrandLogoSize = "header" | "sm" | "md" | "lg" | "xl";

/** A file's viewBox in SVG units; `pad` is the empty margin the file has around the artwork. */
type Art = {
  light: string;
  dark: string;
  width: number;
  height: number;
  pad: { top: number; right: number; bottom: number; left: number };
};

const NO_PAD = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });
const ART: Readonly<Record<BrandLogoVariant, Art>> = Object.freeze({
  mark: { light: "/brand/icon.svg", dark: "/brand/icon.svg", width: 512, height: 512, pad: NO_PAD },
  wordmark: {
    light: "/brand/logo-wordmark-light.svg",
    dark: "/brand/logo-wordmark-dark.svg",
    width: 1085,
    height: 256,
    pad: NO_PAD,
  },
  // The full logo's file has 52-60 units of padding around the artwork; negative margins
  // trim it, so the box (and its alignment with the page) is the artwork itself.
  full: {
    light: "/brand/logo-full-light.svg",
    dark: "/brand/logo-full-dark.svg",
    width: 1177,
    height: 360,
    pad: Object.freeze({ top: 52, right: 52, bottom: 52, left: 60 }),
  },
});

/** Sets `--logo-h` (the artwork's height); literal classes so Tailwind generates them. */
const HEIGHT: Record<BrandLogoSize, string> = {
  header: "[--logo-h:24px] sm:[--logo-h:28px]",
  sm: "[--logo-h:24px]",
  md: "[--logo-h:28px]",
  lg: "[--logo-h:40px]",
  xl: "[--logo-h:48px]",
};
const FULL_LG = "[--logo-h:56px] sm:[--logo-h:64px]";
/** The phone height in px, for the <img> width/height attributes (aspect ratio before CSS applies). */
const BASE_PX: Record<BrandLogoSize, number> = { header: 24, sm: 24, md: 28, lg: 40, xl: 48 };

const isFullLg = (variant: BrandLogoVariant, size: BrandLogoSize) => variant === "full" && size === "lg";

/** Size and trim of one file, scaled from `--logo-h` (inline, so it follows the responsive variable). */
function artStyle({ height, pad }: Art): CSSProperties {
  const drawn = height - pad.top - pad.bottom;
  const at = (units: number) => (units ? `calc(var(--logo-h) * ${-units / drawn})` : "0");
  return {
    height: `calc(var(--logo-h) * ${height / drawn})`,
    width: "auto",
    margin: `${at(pad.top)} ${at(pad.right)} ${at(pad.bottom)} ${at(pad.left)}`,
  };
}

type Props = {
  variant?: BrandLogoVariant;
  size?: BrandLogoSize;
  /** Makes the logo a link (home, or the dashboard when signed in). */
  href?: string;
  /** The link's accessible name when it says where it goes, e.g. "JobTechUko — Dashboard". Default: PRODUCT_NAME. */
  label?: string;
  className?: string;
};

export function BrandLogo({ variant = "wordmark", size = "md", href, label = PRODUCT_NAME, className }: Props) {
  const file = ART[variant];
  const base = isFullLg(variant, size) ? 56 : BASE_PX[size];
  const drawn = file.height - file.pad.top - file.pad.bottom;
  const width = Math.round((file.width * base) / drawn);
  const height = Math.round((file.height * base) / drawn);
  // The image is the label only when nothing else names it: a link has its aria-label, and
  // the mark sits in dialogs that have their own title.
  const alt = href || variant === "mark" ? "" : variant === "full" ? `${PRODUCT_NAME} — ${LOGO_ARTWORK_TAGLINE}` : PRODUCT_NAME;
  const style = artStyle(file);
  const img = (src: string, theme: string, lazy: boolean) => (
    // A plain <img>: an SVG needs no optimisation, and next/image would add a wrapper and a loader.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={lazy ? "lazy" : undefined}
      draggable={false}
      className={cn("max-w-none shrink-0", theme)}
      style={style}
      data-brand={variant}
    />
  );

  const body =
    file.light === file.dark ? (
      img(file.light, "", false)
    ) : (
      <>
        {img(file.light, "dark:hidden", false)}
        {img(file.dark, "hidden dark:block", true)}
      </>
    );

  const classes = cn("inline-flex items-center", isFullLg(variant, size) ? FULL_LG : HEIGHT[size], className);

  if (href) {
    return (
      <Link href={href} aria-label={label} className={cn(classes, "min-h-11 rounded-lg")} data-brand-logo={variant}>
        {body}
      </Link>
    );
  }
  return (
    <span className={classes} data-brand-logo={variant}>
      {body}
    </span>
  );
}
