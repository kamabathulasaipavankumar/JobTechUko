import { PRODUCT_NAME } from "@jobtechuko/shared";
import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { InputModality } from "@/components/motion/input-modality";
import { env } from "@/lib/env";
import "./globals.css";

// Wired to --font-sans / --font-heading in globals.css.
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const DESCRIPTION =
  "Build a job-ready, ATS-friendly resume in minutes, for your first job or your next one. Made in India.";

export const metadata: Metadata = {
  // Absolute base for canonical/OG URLs (app/opengraph-image.tsx is picked up automatically).
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL),
  applicationName: PRODUCT_NAME,
  title: {
    default: `${PRODUCT_NAME}: AI resume builder for students, freshers and job switchers`,
    template: `%s · ${PRODUCT_NAME}`,
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: PRODUCT_NAME,
    locale: "en_IN",
    title: `${PRODUCT_NAME}: AI resume builder for students, freshers and job switchers`,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: `${PRODUCT_NAME}: AI resume builder for students, freshers and job switchers`,
    description: DESCRIPTION,
  },
};

export const viewport: Viewport = {
  // Browser UI color; metadata can't read CSS vars, so this mirrors --background in globals.css.
  themeColor: "#f8fafc",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${jakarta.variable} h-full antialiased`}>
      {/* Browser extensions (e.g. ColorZilla's cz-shortcut-listen) add attributes to <body>
          before hydration; this only ignores attribute diffs on <body> itself, not its children. */}
      <body className="flex min-h-full flex-col" suppressHydrationWarning>
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-primary px-4 py-3 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <InputModality />
        {children}
      </body>
    </html>
  );
}
