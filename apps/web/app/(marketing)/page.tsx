import { ResumeSchema, sampleResume, weakSampleResume } from "@resumora/shared";
import { BeforeAfter } from "@/components/landing/before-after";
import { Hero } from "@/components/landing/hero";
import { Audience, Features, FinalCta, HowItWorks, SectionHeading, SocialProof } from "@/components/landing/sections";
import { PageContainer } from "@/components/layout/page-container";
import { Reveal } from "@/components/motion/reveal";

export default function LandingPage() {
  // Validated at build time: the demo always matches the real resume schema.
  const before = ResumeSchema.parse(weakSampleResume);
  const after = ResumeSchema.parse(sampleResume);

  return (
    <>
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
