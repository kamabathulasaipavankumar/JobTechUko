import { PRODUCT_NAME } from "@jobtechuko/shared";
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  BriefcaseIcon,
  DownloadIcon,
  FileSearchIcon,
  GraduationCapIcon,
  type LucideIcon,
  PencilLineIcon,
  SchoolIcon,
  SparklesIcon,
  TargetIcon,
  UserRoundCheckIcon,
} from "lucide-react";
import { PageContainer } from "@/components/layout/page-container";
import { HoverLift } from "@/components/motion/hover-card";
import { MotionLink } from "@/components/motion/motion-link";
import { Reveal } from "@/components/motion/reveal";
import { StaggerItem, StaggerList } from "@/components/motion/stagger-list";
import { buttonVariants } from "@/components/ui/button";
import { getSocialProof } from "@/lib/marketing/social-proof";
import { cn } from "@/lib/utils";
import { TestimonialMarquee } from "./testimonial-marquee";

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  align = "left",
}: {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
}) {
  return (
    <div className={cn("flex max-w-2xl flex-col gap-3", align === "center" && "mx-auto items-center text-center")}>
      {eyebrow ? <p className="text-sm font-semibold tracking-wide text-primary uppercase">{eyebrow}</p> : null}
      <h2 id={id} className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h2>
      {description ? <p className="text-lg text-muted-foreground">{description}</p> : null}
    </div>
  );
}

/* ---------------------------------------------------------------- Who it's for */

const AUDIENCE: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: GraduationCapIcon,
    title: "Final-year students",
    body: "Turn coursework, projects and internships into a resume that's ready before placement season.",
  },
  {
    icon: UserRoundCheckIcon,
    title: "Freshers",
    body: "Little or no work experience? Lead with skills, projects and achievements, presented the way recruiters scan.",
  },
  {
    icon: SchoolIcon,
    title: "Campus placements",
    body: "Formats that fit Indian placement drives: CGPA or percentage, Class X and XII, and positions of responsibility.",
  },
];

export function Audience() {
  return (
    <section aria-labelledby="audience-heading" className="py-16 sm:py-24">
      <PageContainer className="flex flex-col gap-10">
        <Reveal>
          <SectionHeading
            id="audience-heading"
            eyebrow="Who it's for"
            title="Built for the start of your career"
            description={`${PRODUCT_NAME} is designed around what freshers actually have, not years of experience.`}
          />
        </Reveal>
        <StaggerList inView className="grid gap-4 md:grid-cols-3">
          {AUDIENCE.map(({ icon: Icon, title, body }, i) => (
            <StaggerItem key={title}>
              <HoverLift className="h-full">
                <div className="flex h-full flex-col gap-4 rounded-xl border bg-card p-6 shadow-sm transition-shadow duration-150 hover:shadow-md">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-11 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="font-heading text-3xl font-bold text-muted-foreground/40 tabular-nums" aria-hidden>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="font-heading text-lg font-semibold">{title}</h3>
                  <p className="text-muted-foreground">{body}</p>
                </div>
              </HoverLift>
            </StaggerItem>
          ))}
        </StaggerList>
      </PageContainer>
    </section>
  );
}

/* ---------------------------------------------------------------- How it works */

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: PencilLineIcon, title: "Add your details", body: "Start fresh or bring your current resume. Guided sections make it quick." },
  { icon: SparklesIcon, title: "Tailor it to the role", body: "Paste a job description to see what to highlight. AI suggestions are coming soon." },
  { icon: DownloadIcon, title: "Download and apply", body: "Export a clean, ATS-friendly PDF and start applying with confidence." },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="border-y bg-card py-16 sm:py-24">
      <PageContainer className="flex flex-col gap-12">
        <Reveal>
          <SectionHeading id="how-heading" eyebrow="How it works" title="Three steps to a stronger resume" align="center" />
        </Reveal>
        <StaggerList inView staggerDelay={0.12} className="relative grid gap-10 md:grid-cols-3 md:gap-8">
          {STEPS.map(({ icon: Icon, title, body }, i) => (
            <StaggerItem key={title} className="relative flex flex-col items-center gap-3 text-center">
              {/* Connector to the next step (desktop only, decorative). */}
              {i < STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className="absolute top-7 left-[calc(50%+2.5rem)] hidden h-0.5 w-[calc(100%-5rem+2rem)] bg-gradient-to-r from-primary/40 to-border md:block"
                />
              ) : null}
              <span className="relative inline-flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
                <Icon className="size-6" aria-hidden />
                <span className="absolute -top-2 -right-2 inline-flex size-6 items-center justify-center rounded-full border-2 border-card bg-highlight text-xs font-bold text-highlight-foreground" aria-hidden>
                  {i + 1}
                </span>
              </span>
              <h3 className="font-heading text-lg font-semibold">
                <span className="sr-only">Step {i + 1}: </span>
                {title}
              </h3>
              <p className="max-w-xs text-muted-foreground">{body}</p>
            </StaggerItem>
          ))}
        </StaggerList>
      </PageContainer>
    </section>
  );
}

/* ---------------------------------------------------------------- Features */

const FEATURES: { icon: LucideIcon; title: string; body: string; soon?: boolean }[] = [
  {
    icon: BadgeCheckIcon,
    title: "ATS-friendly templates",
    body: "Clean, single-column layouts with standard headings that applicant tracking systems can parse.",
  },
  {
    icon: TargetIcon,
    title: "Job-description matching",
    body: "Compare your resume with a job description to see which skills and keywords to bring forward.",
    soon: true,
  },
  {
    icon: BriefcaseIcon,
    title: "Fresher-first sections",
    body: "CGPA or percentage, Class X/XII, projects, internships, certifications and positions of responsibility.",
  },
  {
    icon: FileSearchIcon,
    title: "PDF download",
    body: "Export a crisp PDF that looks the same on every device and recruiter's screen.",
    soon: true,
  },
];

export function Features() {
  return (
    <section aria-labelledby="features-heading" className="py-16 sm:py-24">
      <PageContainer className="flex flex-col gap-10">
        <Reveal>
          <SectionHeading
            id="features-heading"
            eyebrow="Features"
            title="Everything a fresher's resume needs"
            description="Focused tools, no clutter. More are on the way."
          />
        </Reveal>
        <StaggerList inView className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, body, soon }) => (
            <StaggerItem key={title} className="flex gap-4 rounded-xl border bg-card p-6 shadow-sm">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="flex flex-col gap-1.5">
                <h3 className="flex flex-wrap items-center gap-2 font-heading text-lg font-semibold">
                  {title}
                  {soon ? (
                    <span className="rounded-full bg-highlight px-2 py-0.5 text-xs font-semibold text-highlight-foreground">
                      Coming soon
                    </span>
                  ) : null}
                </h3>
                <p className="text-muted-foreground">{body}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerList>
      </PageContainer>
    </section>
  );
}

/* ---------------------------------------------------------------- Social proof */

/** Renders nothing unless the feature flag is on AND real data exists. */
export function SocialProof() {
  const { stats, testimonials } = getSocialProof();
  if (stats.length === 0 && testimonials.length === 0) return null;

  return (
    <section aria-labelledby="proof-heading" className="py-16 sm:py-24">
      <PageContainer className="flex flex-col gap-10">
        <Reveal>
          <SectionHeading id="proof-heading" title="Students are getting noticed" align="center" />
        </Reveal>
        {stats.length > 0 ? (
          <StaggerList inView className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {stats.map((s) => (
              <StaggerItem key={s.label} className="flex flex-col items-center gap-1 rounded-xl border bg-card p-5 text-center shadow-sm">
                <span className="font-heading text-3xl font-bold text-primary tabular-nums">{s.value}</span>
                <span className="text-sm text-muted-foreground">{s.label}</span>
              </StaggerItem>
            ))}
          </StaggerList>
        ) : null}
        {testimonials.length > 0 ? <TestimonialMarquee testimonials={testimonials} /> : null}
      </PageContainer>
    </section>
  );
}

/* ---------------------------------------------------------------- Final CTA */

export function FinalCta() {
  return (
    <section aria-labelledby="cta-heading" className="bg-gradient-to-r from-brand-from to-brand-to text-brand-foreground">
      <Reveal>
        <PageContainer className="flex flex-col items-center gap-6 py-16 text-center sm:py-20">
          <h2 id="cta-heading" className="font-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Placement season is coming. Be ready.
          </h2>
          <p className="max-w-prose text-lg">
            Create your resume today. It takes a few minutes, and it&apos;s free to start.
          </p>
          <MotionLink
            href="/signup?intent=build"
            className={buttonVariants({
              size: "lg",
              variant: "secondary",
              className:
                "shadow-md focus-visible:ring-brand-foreground focus-visible:ring-offset-brand-from",
            })}
          >
            Build my resume, it&apos;s free
            <ArrowRightIcon data-icon="inline-end" aria-hidden />
          </MotionLink>
        </PageContainer>
      </Reveal>
    </section>
  );
}
