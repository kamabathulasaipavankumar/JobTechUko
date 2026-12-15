import { DeletionNotice } from "@/components/landing/deletion-notice";
import { PRODUCT_NAME, ResumeSchema, sampleResume, weakSampleResume } from "@jobtechuko/shared";
import type { Metadata } from "next";
import { BeforeAfter } from "@/components/landing/before-after";
import { Hero } from "@/components/landing/hero";
import { Audience, Features, FinalCta, HowItWorks, SectionHeading, SocialProof } from "@/components/landing/sections";
import { PageContainer } from "@/components/layout/page-container";
import { Reveal } from "@/components/motion/reveal";

export const metadata: Metadata = {
  title: { absolute: `${PRODUCT_NAME}: AI resume builder for final-year students and freshers` },
  description:
    "Build a job-ready, ATS-friendly resume in minutes. CGPA, Class X/XII, projects and internships built in, made for freshers in India.",
  alternates: { canonical: "/" },
  openGraph: { title: `${PRODUCT_NAME}: AI resume builder for final-year students and freshers` },
};

export default function LandingPage() {
  // Validated at build time: the demo always matches the real resume schema.
  const before = ResumeSchema.parse(weakSampleResume);
  const after = ResumeSchema.parse(sampleResume);

  return (
    <>
      <DeletionNotice />
      <Hero />

      <section aria-labelledby="compare-heading" className="py-16 sm:py-24">
        <PageContainer className="flex flex-col gap-10">
          <Reveal>
            <SectionHeading
              id="compare-heading"
              eyebrow="Before and after"
              title="Same student. A much stronger resume."
              description="Vague duties become specific results, skills become relevant, and the layout gets out of the way. Drag the slider to compare."
              align="center"
            />
          </Reveal>
          <Reveal>
            <BeforeAfter before={before} after={after} />
          </Reveal>
          <p className="sr-only">
            The before version has no headline, a generic objective, vague bullets like
            &ldquo;Worked on backend tasks&rdquo; and unrelated skills. The after version adds a
            clear headline, measurable internship results, project impact and grouped technical skills.
          </p>
        </PageContainer>
      </section>

      <Audience />
      <HowItWorks />
      <Features />
      <SocialProof />
      <FinalCta />
    </>
  );
}
