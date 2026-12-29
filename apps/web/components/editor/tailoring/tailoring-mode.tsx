"use client";

import {
  jobLine,
  MATCH_BAND_LABEL,
  matchBand,
  matchGains,
  matchJob,
  type Resume,
  termKey,
  USER_SKILL_LEVEL_LABEL,
  userSkillPlace,
  userSkillText,
} from "@jobtechuko/shared";
import { InfoIcon, RefreshCwIcon, UserCheckIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, use, useMemo, type ComponentProps } from "react";
import { ScoreRing } from "@/components/editor/analysis/score-ring";
import { MatchDelta } from "@/components/tailor/match-delta";
import { MatchResult } from "@/components/tailor/match-result";
import { buttonVariants } from "@/components/ui/button";
import { tailorHref } from "@/lib/tailor-href";
import type { CopyDrafts, TailoringContext } from "@/lib/tailoring/context";
import { cn } from "@/lib/utils";
import { TrackerActions } from "./tracker-actions";
import { CoverLetterCard } from "./cover-letter-card";
import { ApplicationDrafts } from "./application-drafts";
import { BaseTailoring, type BaseTailoringProps } from "./base-tailoring";

/**
 * The editor's Tailoring mode (?view=tailoring).
 * - A base resume: the whole tailoring (BaseTailoring): match, proposals and
 *   "Save as new resume", with the tailored copy in the preview.
 * - A tailored copy: its job and the match, live as the student edits (with
 *   the base's match as "before"), "Base updated since tailoring" when the
 *   base changed after this copy was made, and Re-tailor (opens the base's
 *   Tailoring for the same job: no new match needed).
 */
export function TailoringMode({
  context,
  resumeSavedAt,
  onDownloadPdf,
  ...props
}: Omit<BaseTailoringProps, "context"> & {
  context: TailoringContext;
  /** The editor's last autosave ("Your resume changed after this draft was made"). */
  resumeSavedAt: string | null;
  /** The editor's Download PDF (saves first; asks about placeholders). */
  onDownloadPdf: () => void;
}) {
  const pending = context.kind === "copy" ? context.drafts : undefined;
  const drafts = (email: NonNullable<Extract<TailoringContext, { kind: "base" }>["email"]>) => (
    <>
      <ApplicationDrafts
        drafts={pending}
        resumeId={props.resumeId}
        doc={props.doc}
        email={email}
        resumeSavedAt={resumeSavedAt}
        flushAndWait={props.flushAndWait}
        onDownloadPdf={onDownloadPdf}
      />
      <Suspense fallback={null}>
        <LetterAfterRead drafts={pending} resumeId={props.resumeId} doc={props.doc} email={email}
          initial={context.letter ?? null} resumeSavedAt={resumeSavedAt} flushAndWait={props.flushAndWait} />
      </Suspense>
    </>
  );
  if (context.kind === "base") {
    // A copy whose job was deleted reads as a base; its saved draft still shows (drafting again is off).
    if (!context.email) return <BaseTailoring context={context} {...props} />;
    return (
      <div className="flex flex-col gap-6">
        <BaseTailoring context={context} {...props} />
        {drafts(context.email)}
      </div>
    );
  }
  return <>
    {context.tracker && <TrackerActions tracker={context.tracker} job={context.job?.job} copy={props.resumeId} />}
    <CopyTailoring context={context} doc={props.doc} onAddSkill={props.onAddSkill} drafts={drafts(context.email)} />
  </>;
}

function LetterAfterRead({ drafts, ...props }: ComponentProps<typeof CoverLetterCard> & { drafts?: CopyDrafts }) {
  const stored = drafts ? use(drafts) : undefined;
  if (stored === null) return null;
  return <CoverLetterCard {...props} initial={stored ? stored.letter : props.initial} />;
}

function CopyTailoring({
  context,
  doc,
  onAddSkill,
  drafts,
}: {
  context: Extract<TailoringContext, { kind: "copy" }>;
  doc: Resume;
  onAddSkill: () => void;
  /** The "Application drafts" card. */
  drafts: React.ReactNode;
}) {
  const { job, base } = context;
  const extraction = job?.extraction ?? null;
  const match = useMemo(() => (extraction ? matchJob(doc, extraction) : null), [doc, extraction]);
  const before = useMemo(() => (extraction && base?.resume ? matchJob(base.resume, extraction) : undefined), [extraction, base]);
  const gains = useMemo(() => (match && before ? matchGains(before, match) : []), [match, before]);
  const retailorHref = base ? tailorHref(base.id, job?.job.id) : null;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="copy-match-heading" className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5">
        {match && match.score !== null ? (
          <ScoreRing
            score={match.score}
            band={matchBand(match.score)}
            label={MATCH_BAND_LABEL[matchBand(match.score)]}
            labelBelow
            className="size-20 shrink-0 sm:size-24"
          />
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="copy-match-heading" className="font-heading text-lg font-bold">
            {job ? `Tailored for ${jobLine(job.job)}` : "Tailored resume"}
          </h2>
          {match ? (
            <p className="text-sm" role="status" aria-live="polite" aria-atomic="true">
              {match.score === null ? (
                <span className="font-semibold">Not enough technical terms to score this job.</span>
              ) : before && before.score !== null ? (
                <MatchDelta before={before.score} after={match.score} />
              ) : (
                <>Job match {match.score}</>
              )}
            </p>
          ) : null}
          {base ? (
            <p className="text-sm text-muted-foreground">
              Made from{" "}
              <Link href={`/resume/${base.id}`} className="font-medium text-foreground underline underline-offset-4">
                {base.title}
              </Link>
              , which tailoring never changes.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Its base resume was deleted. This copy works on its own.</p>
          )}
        </div>
      </section>

      {base?.updatedSince ? (
        <div className="flex items-start gap-3 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">Base updated since tailoring.</span> Your base resume changed after this copy was made.
            Re-tailor to start from the latest version.
          </p>
        </div>
      ) : null}

      {drafts}

      {context.tailoring?.userAdded?.length ? (
        <section aria-labelledby="copy-yours-heading" className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs sm:p-5">
          <h3 id="copy-yours-heading" className="flex items-center gap-2 text-sm font-semibold">
            <UserCheckIcon className="size-4" aria-hidden />
            Added by you
          </h3>
          <ul className="flex flex-col gap-1.5 text-sm">
            {context.tailoring.userAdded.map((u) => (
              <li key={u.id} className="break-words">
                <span className="font-medium">{userSkillText(u)}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {USER_SKILL_LEVEL_LABEL[u.level]} · {userSkillPlace(doc, u)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Skills you said you know when tailoring. Re-tailoring for this job starts with them.</p>
        </section>
      ) : null}

      {match && job ? (
        <MatchResult
          match={match}
          before={before}
          gains={gains}
          job={job.job}
          headingLevel={3}
          hideScore
          onAdd={onAddSkill}
          addedByYou={new Set((context.tailoring?.userAdded ?? []).map((u) => termKey(u.term)))}
        />
      ) : (
        <p className="rounded-xl border bg-card p-4 text-sm">This copy&apos;s job description is no longer stored, so its match can&apos;t be shown.</p>
      )}

      {retailorHref ? (
        <Link href={retailorHref} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          <RefreshCwIcon data-icon="inline-start" aria-hidden />
          Re-tailor for this job
        </Link>
      ) : null}
    </div>
  );
}
