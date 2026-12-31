import { editorHref } from "@/lib/editor-href";
import { ATS_BAND_LABEL, atsBand, type UsageSummary } from "@jobtechuko/shared";
import {
  ArrowRightIcon,
  BriefcaseBusinessIcon,
  CheckIcon,
  CircleAlertIcon,
  FilesIcon,
  FileUpIcon,
  GaugeIcon,
  LightbulbIcon,
  MailIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { BAND_BADGE, CountUp, ProgressRing } from "@/components/dashboard/progress-ring";
import { buttonVariants } from "@/components/ui/button";
import type { DashboardStats } from "@/lib/resumes";
import { tailorHref } from "@/lib/tailor-href";
import { cn } from "@/lib/utils";
import { DismissGettingStarted } from "./dismiss-getting-started";
import { dashboardInsights } from "./insights";
import { NewResumeMenu, type DuplicateSource } from "./new-resume-button";
import { SURFACE } from "./resume-card";
import type { DashboardItem } from "./types";

const delay = (i: number): CSSProperties => ({ animationDelay: `${i * 40}ms` });
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Welcome({
  firstName,
  stats,
  sources,
}: {
  firstName: string | undefined;
  stats: DashboardStats;
  sources: readonly DuplicateSource[];
}) {
  const firstVisit = stats.total === 0;
  const greeting = firstVisit ? "Welcome" : "Welcome back";
  const summary = [
    plural(stats.total, "resume"),
    stats.bestAts ? `best ATS score ${stats.bestAts.score}` : null,
    stats.placeholders > 0 ? `${plural(stats.placeholders, "placeholder")} to fill` : null,
  ].filter(Boolean);
  return (
    <section
      aria-labelledby="welcome-heading"
      className={cn(SURFACE, "flex animate-rise flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6")}
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1 id="welcome-heading" className="font-heading text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          {firstName ? `${greeting}, ${firstName}` : greeting} <span aria-hidden>👋</span>
        </h1>
        <p className="text-muted-foreground">
          {firstVisit ? "Start a new resume or import the one you have." : summary.join(" · ")}
        </p>
      </div>
      {/* The empty state carries the first-visit actions (one primary per screen). */}
      {firstVisit ? null : (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Link href="/resume/import" className={cn(buttonVariants({ variant: "outline" }), "bg-card")}>
            <FileUpIcon data-icon="inline-start" aria-hidden />
            Import resume
          </Link>
          <NewResumeMenu sources={sources} className="w-full sm:w-auto" />
        </div>
      )}
    </section>
  );
}

function Tile({
  i,
  href,
  icon: Icon,
  label,
  badge,
  visual,
  children,
}: {
  i: number;
  href: string;
  icon: typeof GaugeIcon;
  label: string;
  badge?: ReactNode;
  visual?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="animate-rise" style={delay(i)}>
      <Link
        href={href}
        className={cn(
          SURFACE,
          "group flex h-full flex-col gap-3 p-4 transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-md sm:p-5",
        )}
      >
        <span className="flex items-start justify-between gap-2 text-xs text-muted-foreground sm:text-sm">
          <span className="flex min-w-0 items-start gap-2">
            <Icon className="mt-px size-4 shrink-0" aria-hidden />
            <span>{label}</span>
          </span>
          {badge ?? (
            <ArrowRightIcon className="size-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5" aria-hidden />
          )}
        </span>
        <span className="flex items-end justify-between gap-2">
          <span className="flex min-w-0 flex-col">{children}</span>
          {visual}
        </span>
      </Link>
    </li>
  );
}

const BIG = "font-heading text-2xl font-bold sm:text-3xl";
const OUT_OF = <span className="text-base font-semibold text-muted-foreground">/100</span>;

export function Tiles({ stats, usage }: { stats: DashboardStats; usage: UsageSummary | null }) {
  const latest = stats.latest?.id;
  const bandsKnown = stats.bands.strong + stats.bands.good + stats.bands.needs_work;
  const analysis = usage?.monthly.analysis;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="Your resume stats">
      <Tile
        i={1}
        href={stats.bestAts ? editorHref(stats.bestAts.id, { view: "analysis" }) : "#resumes"}
        icon={GaugeIcon}
        label="ATS score"
        visual={stats.bestAts ? <ProgressRing value={stats.bestAts.score} size={44} stroke={5} band={atsBand(stats.bestAts.score)} /> : null}
      >
        {stats.bestAts ? (
          <span className={BIG}>
            <CountUp value={stats.bestAts.score} />
            {OUT_OF}
          </span>
        ) : (
          <span className={BIG}>–</span>
        )}
        <span className="text-xs text-muted-foreground">Your best resume</span>
      </Tile>
      <Tile
        i={2}
        href="#resumes"
        icon={FilesIcon}
        label="Resumes"
        visual={
          bandsKnown > 0 ? (
            <span className="mb-1.5 flex h-2 w-14 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span className="bg-success" style={{ width: `${(stats.bands.strong / bandsKnown) * 100}%` }} />
              <span className="bg-primary" style={{ width: `${(stats.bands.good / bandsKnown) * 100}%` }} />
              <span className="bg-highlight-foreground" style={{ width: `${(stats.bands.needs_work / bandsKnown) * 100}%` }} />
            </span>
          ) : null
        }
      >
        <span className={BIG}>
          <CountUp value={stats.total} />
        </span>
        <span className="text-xs text-muted-foreground">
          {stats.bands.strong} Strong
          <span className="sr-only">
            , {stats.bands.good} Good, {stats.bands.needs_work} Needs work
          </span>
        </span>
      </Tile>
      <Tile
        i={3}
        href={stats.lowestAts ? editorHref(stats.lowestAts.id, { view: "analysis" }) : "#resumes"}
        icon={ShieldCheckIcon}
        label="Average ATS score"
        badge={
          stats.averageAts !== null ? (
            <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold", BAND_BADGE[atsBand(stats.averageAts)])}>
              {ATS_BAND_LABEL[atsBand(stats.averageAts)]}
            </span>
          ) : undefined
        }
      >
        {stats.averageAts !== null ? (
          <span className={BIG}>
            <CountUp value={stats.averageAts} />
            {OUT_OF}
          </span>
        ) : (
          <span className={BIG}>–</span>
        )}
        <span className="text-xs text-muted-foreground">Across {plural(stats.total, "resume")}</span>
      </Tile>
      <Tile
        i={4}
        href={latest ? editorHref(latest, { view: "analysis" }) : "#resumes"}
        icon={SparklesIcon}
        label="AI analyses"
        badge={
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
            <SparklesIcon className="size-3" aria-hidden />
            AI
          </span>
        }
      >
        <span className={BIG}>{analysis ? <CountUp value={analysis.used} /> : "–"}</span>
        <span className="text-xs text-muted-foreground">
          {analysis ? `run this month · ${Math.max(0, analysis.limit - analysis.used)} left` : "this month"}
        </span>
      </Tile>
    </ul>
  );
}

type Step = { title: string; body: string; state: "done" | "next" | "todo"; href?: string; cta?: string };

/**
 * Three steps until dismissed (stored on the profile) or all are done: a resume
 * worth sending (strength 60+), AI feedback, then a first tailored copy.
 */
export function GettingStarted({ stats }: { stats: DashboardStats }) {
  const latest = stats.latest;
  if (!latest) return null;
  const built = (stats.best?.strength ?? 0) >= 60;
  const analyzed = stats.analyzed;
  const tailored = stats.tailored > 0;
  if (built && analyzed && tailored) return null;
  const target = stats.tailorTarget ?? latest;
  const steps: Step[] = [
    {
      title: "Build your resume",
      body: "Fill in your experience or education, projects and skills.",
      state: built ? "done" : "next",
      href: `/resume/${latest.id}`,
      cta: "Continue your latest resume",
    },
    {
      title: "Get AI feedback",
      body: "Open a resume, then Analysis → Get AI feedback.",
      state: analyzed ? "done" : built ? "next" : "todo",
      href: editorHref(latest.id, { view: "analysis" }),
      cta: "Open your latest resume",
    },
    {
      title: "Tailor to a job",
      body: "Paste a job description; get a copy matched to it. Your resume stays as it is.",
      state: tailored ? "done" : built && analyzed ? "next" : "todo",
      href: tailorHref(target.id),
      cta: "Tailor your resume",
    },
  ];
  const done = steps.filter((s) => s.state === "done").length;
  return (
    <section aria-labelledby="start-heading" className={cn(SURFACE, "relative animate-rise p-4 sm:p-5")} style={delay(5)}>
      <div className="pr-12">
        <h2 id="start-heading" className="font-heading text-base font-semibold">
          Getting started
        </h2>
        <p className="text-sm text-muted-foreground">{done} of {steps.length} done</p>
      </div>
      <DismissGettingStarted className="absolute top-2 right-2" />
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className={cn(
              "flex gap-3 rounded-lg border p-3",
              step.state === "next" && "border-ring bg-accent/40",
            )}
          >
            <span
              className={cn(
                "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                step.state === "done" && "bg-success text-success-foreground",
                step.state === "next" && "bg-primary text-primary-foreground",
                step.state === "todo" && "bg-muted text-muted-foreground",
              )}
              aria-hidden
            >
              {step.state === "done" ? <CheckIcon className="size-4" /> : i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="font-medium">
                {step.title}
                {step.state === "done" ? <span className="ml-2 text-sm font-semibold text-success">Done</span> : null}
              </p>
              <p className="text-sm text-muted-foreground">{step.body}</p>
              {step.state === "next" && step.href ? (
                <Link
                  href={step.href}
                  className="mt-1 inline-flex min-h-11 items-center self-start rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline sm:min-h-0"
                >
                  {step.cta}
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function JobsTile({ counts }: { counts: { total: number; applied: number; interview: number } | null }) {
  return <Link href="/jobs" className={cn(SURFACE, "flex min-h-11 flex-wrap items-center gap-3 p-4 hover:border-primary")}>
    <BriefcaseBusinessIcon className="size-5 text-primary" aria-hidden />
    <h2 className="font-semibold">Job tracker</h2>
    <span className="text-sm text-muted-foreground">{counts
      ? `${counts.total} total · ${counts.applied} applied · ${counts.interview} in interview`
      : "Open jobs"}</span>
    <ArrowRightIcon aria-hidden className="ml-auto size-4" />
  </Link>;
}

export function Recommendations({ items }: { items: DashboardItem[] }) {
  const insights = dashboardInsights(items);
  const copy = items.find(item => item.tailored);
  const base = items[0];
  const letterHref = copy ? editorHref(copy.id, { view: "tailoring" }) + "#cover-letter"
    : base ? tailorHref(base.id) : "/dashboard";
  return (
    <section aria-labelledby="reco-heading" className="flex flex-col gap-4">
      <h2 id="reco-heading" className="font-heading text-lg font-semibold sm:text-xl">
        Recommendations
      </h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(SURFACE, "min-w-0 p-5")}>
          <h3 className="flex items-center gap-2 font-heading font-semibold">
            <SparklesIcon className="size-4 text-primary" aria-hidden />
            Suggested fixes
          </h3>
          {insights.length > 0 ? (
            <ul className="mt-3 flex flex-col">
              {insights.map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="group flex min-h-11 items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted">
                    {item.placeholder ? (
                      <CircleAlertIcon className="size-4 shrink-0 text-highlight-foreground" aria-hidden />
                    ) : (
                      <LightbulbIcon className="size-4 shrink-0 text-primary" aria-hidden />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{item.text}</span>
                      <span className="block truncate text-xs text-muted-foreground">{item.where}</span>
                    </span>
                    <ArrowRightIcon
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Nothing to fix right now. Nice work.</p>
          )}
        </div>
        <div className={cn(SURFACE, "min-w-0 p-5")}>
          <h3 className="flex items-center gap-2 font-heading font-semibold">
            <ArrowRightIcon className="size-4 text-primary" aria-hidden />
            Application tools
          </h3>
          <ul className="mt-3 flex flex-col gap-1">
            <li className="flex items-start gap-3 px-2 py-2.5">
              <MailIcon className="mt-1 size-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0 text-sm">
                <h4 className="font-medium">Cover letters</h4>
                <p className="text-muted-foreground">Open a tailored copy in Tailoring. Find Cover letter below Application email.</p>
                <Link href={letterHref} className="inline-flex min-h-11 max-w-full items-center font-semibold text-primary hover:underline [overflow-wrap:anywhere]">
                  {copy ? `Open cover letter for ${copy.title}` : base ? "Tailor a resume first" : "View all resumes"}
                </Link>
              </div>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

/** First visit: two ways to start (first resume or work experience), and import beside them. */
export function EmptyDashboard({ createAction }: { createAction: ReactNode }) {
  return (
    <section
      aria-labelledby="empty-heading"
      className={cn(SURFACE, "flex animate-rise flex-col items-center gap-6 border-dashed px-6 py-12 text-center sm:py-16")}
      style={delay(1)}
    >
      <BrandLogo variant="full" size="lg" className="text-left" />
      <div className="flex max-w-md flex-col gap-2">
        <h2 id="empty-heading" className="font-heading text-xl font-semibold">
          Let&apos;s get your resume ready
        </h2>
        <p className="text-muted-foreground">
          Pick the start that fits you. You can change the template and section order any time. We&apos;ll help you
          turn your details into a clean, ATS-friendly resume, and we never invent anything.
        </p>
      </div>
      {createAction}
      <div className="flex w-full max-w-xl flex-col items-center gap-2 border-t pt-5">
        <p className="text-sm text-muted-foreground">Already have a resume? Import it and we&apos;ll keep your wording.</p>
        <Link href="/resume/import" className={cn(buttonVariants({ variant: "outline" }), "w-full bg-card sm:w-auto")}>
          <FileUpIcon data-icon="inline-start" aria-hidden />
          Import a PDF or DOCX
        </Link>
      </div>
    </section>
  );
}

