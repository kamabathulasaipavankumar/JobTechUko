import { ResumeSchema, sampleResume } from "@resumora/shared";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  GraduationCapIcon,
  SparklesIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { MarketingHeader } from "@/components/layout/marketing-header";
import { PageContainer } from "@/components/layout/page-container";
import { FadeIn } from "@/components/motion/fade-in";
import { StaggerItem, StaggerList } from "@/components/motion/stagger-list";
import { ResumePreview } from "@/components/resume/resume-preview";
import { buttonVariants } from "@/components/ui/button";

const features: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: BadgeCheckIcon,
    title: "ATS-friendly from day one",
    body: "Clean, single-column layouts and clear section headings that applicant tracking systems can read.",
  },
  {
    icon: GraduationCapIcon,
    title: "Made for Indian freshers",
    body: "CGPA or percentage, Class X and XII, internships, projects and positions of responsibility, all built in.",
  },
  {
    icon: SparklesIcon,
    title: "AI that writes with you",
    body: "Turn rough notes into strong, specific bullet points. You stay in control of every word.",
  },
];

const steps = [
  { title: "Add your details", body: "Education, projects, internships and skills, in simple guided sections." },
  { title: "Polish with AI", body: "Get suggestions that make your impact clear, using free credits." },
  { title: "Download and apply", body: "Export a clean PDF and start applying to placements and jobs." },
];

export default function LandingPage() {
  // Validated at build time: the demo always matches the real schema.
  const demo = ResumeSchema.parse(sampleResume);

  return (
    <>
      <MarketingHeader />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {/* Hero: headline and CTAs render immediately (no entrance animation) for fast LCP. */}
        <section className="bg-gradient-to-b from-accent/70 to-background">
          <PageContainer className="grid items-center gap-12 py-16 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:py-24">
            <div className="flex flex-col items-start gap-6">
              <p className="inline-flex items-center gap-2 rounded-full bg-highlight px-3 py-1 text-sm font-semibold text-highlight-foreground">
                <SparklesIcon className="size-4" aria-hidden />
                Free for students
              </p>
              <h1 className="font-heading text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
                Your first job-ready resume, in minutes
              </h1>
              <p className="max-w-prose text-lg text-muted-foreground">
                Resumora helps final-year students and freshers in India turn projects, internships
                and college achievements into a resume recruiters actually read.
              </p>
              <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                <Link href="/signup" className={buttonVariants({ size: "lg" })}>
                  Build my resume, it&apos;s free
                  <ArrowRightIcon data-icon="inline-end" aria-hidden />
                </Link>
                <Link href="/login" className={buttonVariants({ size: "lg", variant: "outline" })}>
                  Log in
                </Link>
              </div>
            </div>
            <FadeIn delay={0.1}>
              <figure className="mx-auto w-full max-w-md lg:max-w-none">
                <ResumePreview resume={demo} className="lg:rotate-1" />
                <figcaption className="mt-3 text-center text-sm text-muted-foreground">
                  A sample fresher resume built with Resumora
                </figcaption>
              </figure>
            </FadeIn>
          </PageContainer>
        </section>

        <section aria-labelledby="features-heading" className="py-16 sm:py-20">
          <PageContainer className="flex flex-col gap-10">
            <div className="flex max-w-2xl flex-col gap-3">
              <h2 id="features-heading" className="font-heading text-3xl font-bold tracking-tight">
                Everything a fresher&apos;s resume needs
              </h2>
              <p className="text-lg text-muted-foreground">
                No experience? No problem. Resumora is built around what you already have.
              </p>
            </div>
            <StaggerList inView className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }) => (
                <StaggerItem key={title} className="flex flex-col gap-3 rounded-xl border bg-card p-6 shadow-sm">
                  <span className="inline-flex size-11 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="font-heading text-lg font-semibold">{title}</h3>
                  <p className="text-muted-foreground">{body}</p>
                </StaggerItem>
              ))}
            </StaggerList>
          </PageContainer>
        </section>

        <section aria-labelledby="how-heading" className="border-y bg-card py-16 sm:py-20">
          <PageContainer className="flex flex-col gap-10">
            <h2 id="how-heading" className="font-heading text-3xl font-bold tracking-tight">
              How it works
            </h2>
            <StaggerList inView className="grid gap-8 sm:grid-cols-3">
              {steps.map((step, i) => (
                <StaggerItem key={step.title} className="flex flex-col gap-3">
                  <span
                    className="inline-flex size-10 items-center justify-center rounded-full bg-primary font-heading font-bold text-primary-foreground"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <h3 className="font-heading text-lg font-semibold">
                    <span className="sr-only">Step {i + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="text-muted-foreground">{step.body}</p>
                </StaggerItem>
              ))}
            </StaggerList>
          </PageContainer>
        </section>

        <section aria-labelledby="cta-heading" className="py-16 sm:py-20">
          <PageContainer>
            <div className="flex flex-col items-center gap-6 rounded-2xl bg-primary px-6 py-12 text-center text-primary-foreground shadow-md sm:px-12">
              <h2 id="cta-heading" className="font-heading text-3xl font-bold tracking-tight">
                Placement season is coming. Be ready.
              </h2>
              <p className="max-w-prose text-lg">
                Create your resume today. It takes a few minutes, and it&apos;s free.
              </p>
              <Link
                href="/signup"
                className={buttonVariants({
                  size: "lg",
                  variant: "secondary",
                  className: "focus-visible:ring-primary-foreground focus-visible:ring-offset-primary",
                })}
              >
                Get started for free
                <ArrowRightIcon data-icon="inline-end" aria-hidden />
              </Link>
            </div>
          </PageContainer>
        </section>
      </main>

      <footer className="border-t py-8">
        <PageContainer className="flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
          <Logo />
          <p>Made in India for students and freshers.</p>
        </PageContainer>
      </footer>
    </>
  );
}
