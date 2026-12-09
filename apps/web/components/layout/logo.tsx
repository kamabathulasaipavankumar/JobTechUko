import { PRODUCT_NAME } from "@jobtechuko/shared";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Brand mark: the app icon (`public/brand/icon.svg`, ~1 KB, cached). Decorative:
 * the product name is always written next to it or in the surrounding heading.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    // A plain <img>: an SVG needs no optimisation, and next/image would add a wrapper and a loader.
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/brand/icon.svg" alt="" width={32} height={32} className={cn("size-8 shrink-0 rounded-lg shadow-xs", className)} />
  );
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex min-h-11 items-center gap-2 rounded-lg font-heading text-lg font-bold tracking-tight text-foreground",
        className,
      )}
    >
      <LogoMark />
      <span>{PRODUCT_NAME}</span>
    </Link>
  );
}
