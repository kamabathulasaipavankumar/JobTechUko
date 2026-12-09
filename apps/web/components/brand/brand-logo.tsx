import { PRODUCT_NAME, PRODUCT_NAME_PARTS, PRODUCT_TAGLINE } from "@jobtechuko/shared";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The one logo (docs/design-system/MASTER.md, "Brand"):
 * - `mark`: the app icon only
 * - `wordmark`: icon + name ("JobTech" in the text colour, "Uko" in `brand-accent`)
 * - `full`: icon + name + tagline
 *
 * The name is live text in the app font (Plus Jakarta Sans, 800), so the only
 * download is the ~1 KB icon SVG. The icon is decorative (`alt=""`); the name
 * is read once, from `PRODUCT_NAME`, as the link's accessible name or as
 * screen-reader text.
 */
export type BrandLogoVariant = "mark" | "wordmark" | "full";

/**
 * Icon height: `header` 24px on phones, 28px from `sm`; `sm` 24px; `md` 28px;
 * `lg` 40px (hero, sign-in pages, empty state); `xl` 48px (dialogs, mark only).
 */
export type BrandLogoSize = "header" | "sm" | "md" | "lg" | "xl";

const ICON: Record<BrandLogoSize, string> = {
  header: "size-6 rounded-md sm:size-7 sm:rounded-lg",
  sm: "size-6 rounded-md",
  md: "size-7 rounded-lg",
  lg: "size-10 rounded-xl",
  xl: "size-12 rounded-xl",
};
/** Intrinsic size on the <img>, so the box is reserved before the SVG arrives. */
const ICON_PX: Record<BrandLogoSize, number> = { header: 28, sm: 24, md: 28, lg: 40, xl: 48 };
const NAME: Record<BrandLogoSize, string> = {
  header: "text-lg sm:text-xl",
  sm: "text-lg",
  md: "text-xl",
  lg: "text-3xl",
  xl: "text-4xl",
};
const GAP: Record<BrandLogoSize, string> = {
  header: "gap-2",
  sm: "gap-2",
  md: "gap-2",
  lg: "gap-3",
  xl: "gap-3",
};
const TAGLINE: Record<BrandLogoSize, string> = {
  header: "text-xs",
  sm: "text-xs",
  md: "text-sm",
  lg: "text-sm sm:text-base",
  xl: "text-base",
};

type Props = {
  variant?: BrandLogoVariant;
  size?: BrandLogoSize;
  /** Makes the logo a link (home, or the dashboard when signed in), named "JobTechUko". */
  href?: string;
  /** The link's accessible name when it says where it goes, e.g. "JobTechUko — Dashboard". Default: PRODUCT_NAME. */
  label?: string;
  className?: string;
};

export function BrandLogo({ variant = "wordmark", size = "md", href, label = PRODUCT_NAME, className }: Props) {
  const icon = (
    // A plain <img>: an SVG needs no optimisation, and next/image would add a wrapper and a loader.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/icon.svg"
      alt=""
      width={ICON_PX[size]}
      height={ICON_PX[size]}
      className={cn("shrink-0 shadow-xs", ICON[size])}
      data-brand="mark"
    />
  );

  const body =
    variant === "mark" ? (
      icon
    ) : (
      <>
        {icon}
        <span className="flex min-w-0 flex-col">
          <span
            aria-hidden
            className={cn(NAME[size], "font-heading leading-none font-extrabold tracking-tight whitespace-nowrap")}
            data-brand="name"
          >
            <span className="text-foreground">{PRODUCT_NAME_PARTS[0]}</span>
            <span className="text-brand-accent">{PRODUCT_NAME_PARTS[1]}</span>
          </span>
          {href ? null : <span className="sr-only">{PRODUCT_NAME}</span>}
          {variant === "full" ? (
            <span className={cn("mt-1.5 text-muted-foreground sm:whitespace-nowrap", TAGLINE[size])} data-brand="tagline">
              {PRODUCT_TAGLINE}
            </span>
          ) : null}
        </span>
      </>
    );

  const classes = cn("inline-flex items-center", GAP[size], className);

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
