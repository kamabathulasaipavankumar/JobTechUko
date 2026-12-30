import { MotionProvider } from "@/components/motion/motion-provider";
import { Toaster } from "@/components/ui/sonner";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsentGate } from "@/components/consent/consent-gate";
import { AppHeader } from "@/components/layout/app-header";

// The signed-in app is private: keep it out of search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Signed-in area: sticky app header + main landmark (skip-link target). */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <MotionProvider>
      <Suspense fallback={null}>
        <ConsentGate>
          <AppHeader />
          <main id="main" tabIndex={-1} className="flex flex-1 flex-col py-8 outline-none sm:py-10">
            {children}
          </main>
        </ConsentGate>
      </Suspense>
      <Toaster />
    </MotionProvider>
  );
}
