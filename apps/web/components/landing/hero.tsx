import { CheckIcon, SparklesIcon } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { PageContainer } from "@/components/layout/page-container";
import { FloatingGlow } from "./floating-glow";
import { HeadlineUnderline } from "./headline-underline";
import { HeroToolCard } from "./hero-tool-card";

/** Static hero copy (renders immediately for LCP) + interactive tool card. */
export function Hero() {
  return (
    <section aria-labelledby="hero-heading" className="relative overflow-hidden bg-gradient-to-b from-accent/70 to-background">
      <PageContainer className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 py-6 sm:gap-10 sm:py-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-16 lg:py-24">
        <div className="flex min-w-0 flex-col items-start gap-4 sm:gap-6 lg:pt-8">
          <div className="hidden lg:block"><BrandLogo variant="full" size="lg" /></div>
          <p className="inline-flex items-center gap-2 rounded-full bg-highlight px-3 py-1 text-sm font-semibold text-highlight-foreground">
            <SparklesIcon className="size-4" aria-hidden />
            Free for students
          </p>
          <h1
            id="hero-heading"
            className="font-heading text-4xl leading-[1.1] font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl"
          >
            Land your first job with a resume that <HeadlineUnderline>gets read</HeadlineUnderline>
          </h1>
          <p className="max-w-prose text-base text-muted-foreground sm:text-xl">
            Turn your projects, internships and education into an ATS-friendly resume for your first job.
          </p>
          <ul className="hidden flex-wrap sm:flex gap-x-6 gap-y-2 text-sm font-medium text-foreground">
            {["ATS-friendly", "Made for freshers", "Free to start"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <CheckIcon className="size-4 text-success" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative isolate min-w-0">
          <FloatingGlow />
          <HeroToolCard />
        </div>
      </PageContainer>
    </section>
  );
}
