import { MotionProvider } from "@/components/motion/motion-provider";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "@/components/layout/page-container";
import { FadeIn } from "@/components/motion/fade-in";

/** Centered auth card with the full logo (icon, name, tagline) above it. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="flex flex-1 flex-col items-center justify-center bg-gradient-to-b from-accent/60 to-background py-12 outline-none sm:py-16"
    >
      <PageContainer size="auth" className="flex flex-col items-center gap-6">
        <BrandLogo variant="full" size="lg" href="/" />
        <MotionProvider><FadeIn className="w-full">{children}</FadeIn></MotionProvider>
      </PageContainer>
    </main>
  );
}
