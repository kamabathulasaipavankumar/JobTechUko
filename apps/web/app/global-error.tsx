"use client"; // Error boundaries must be Client Components.

import { PRODUCT_NAME } from "@jobtechuko/shared/brand";
import { Plus_Jakarta_Sans } from "next/font/google";
import { useEffect } from "react";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });

/**
 * Last-resort error page for failures in the root layout. It replaces the
 * root layout, so it brings its own <html>/<body>, styles and font, and uses
 * <title> because metadata exports aren't supported here.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = (error as { digest?: string } | null)?.digest;
  useEffect(() => {
    console.error("Unhandled root error", digest ?? error);
  }, [error, digest]);

  return (
    <html lang="en-IN" className={`${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col items-center justify-center bg-background px-4 text-foreground">
        <title>{`Something went wrong · ${PRODUCT_NAME}`}</title>
        <main className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border bg-card px-6 py-12 text-center shadow-sm">
          <h1 className="font-heading text-xl font-bold">Something went wrong</h1>
          <p className="text-sm text-muted-foreground">
            Your saved work is safe. Please try again in a moment.
            {digest ? <span className="mt-2 block text-xs">Reference: {digest}</span> : null}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => retry()}
              className="min-h-11 cursor-pointer rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Try again
            </button>
            {/* A full page load (not <Link>) so a broken client router can't block recovery. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="inline-flex min-h-11 items-center justify-center rounded-lg border px-4 font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              Back to home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
