import { cn } from "@/lib/utils";

const sizes = {
  narrow: "max-w-3xl",
  default: "max-w-6xl",
  /** Editor with live preview (3 columns at xl). */
  wide: "max-w-[96rem]",
  auth: "max-w-sm",
} as const;

/** Consistent page width and gutters (16px mobile, 24px from sm). */
export function PageContainer({
  children,
  className,
  size = "default",
}: {
  children: React.ReactNode;
  className?: string;
  size?: keyof typeof sizes;
}) {
  return <div className={cn("mx-auto w-full px-4 sm:px-6", sizes[size], className)}>{children}</div>;
}
