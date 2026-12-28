"use client";

import {
  type AcceptedChange,
  acceptedEdit,
  applyResumeEdits,
  jobLine,
  lowMatch,
  lowMatchMessage,
  MATCH_BAND_LABEL,
  matchBand,
  type Resume,
  tailoringReadiness,
  targetFallbacks,
  type TargetLike,
  cleanUserLine,
  termKey,
  type ResumeEdit,
  type UserSkill,
  USER_SKILL_LEVEL_LABEL,
  userSkillEdits,
  userSkillPlace,
  userSkillText,
} from "@jobtechuko/shared";
import { ChevronDownIcon, CircleAlertIcon, SearchXIcon, TargetIcon, UserCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ScoreRing } from "@/components/editor/analysis/score-ring";
import { MatchDelta } from "@/components/tailor/match-delta";
import { MatchResult } from "@/components/tailor/match-result";
import { PROPOSAL_ROWS, MATCH_ROWS, TailorAction } from "@/components/tailor/tailor-action";
import { TailorProgress } from "@/components/tailor/tailor-progress";
import { useTailorSession } from "@/components/tailor/use-tailor-session";
import {
  AppDialog, AppDialogBody,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import type { TailoringContext } from "@/lib/tailoring/context";
import { cn } from "@/lib/utils";
import { JobForm } from "./job-form";
import { KnowSkillDialog } from "./know-skill-dialog";
import { settlePendingFocus } from "./pending-focus";
import { FilteredDebug } from "./filtered-debug";
import { SaveTailored } from "./save-tailored";
import { TailorCards } from "./tailor-cards";
import { TailoredCopies } from "./tailored-copies";
import type { TailorPreview } from "./tailor-preview";

export type BaseTailoringProps = {
  context: Extract<TailoringContext, { kind: "base" }>;
  doc: Resume;
  userId: string;
  resumeId: string;
  flushAndWait: () => Promise<boolean>;
  onEdit: () => void;
  onAddSkill: () => void;
  onPreview: (preview: TailorPreview | null) => void;
  onHighlight: (target: TargetLike | null, from: HTMLElement | null) => void;
  onShowInPreview: (target: TargetLike) => void;
  /** "Also add to my base resume": the editor's applyEdits (one undo step, autosave). True when written. */
  onAddToBase: (edits: ResumeEdit[], label: string) => boolean;
};

/**
 * Tailoring on a base resume, top to bottom: the job match (before → after),
 * the job description (folded away once matched), what the job asks for
 * (You have / Missing), "Tailor my resume", then the proposals as cards. The
 * preview beside it shows the tailored copy (the editor's live document with
 * the accepted changes), never the base: nothing here goes through the
 * editor's document, autosave or undo (B8).
 */
export function BaseTailoring({
  context,
  doc,
  userId,
  resumeId,
  flushAndWait,
  onEdit,
  onAddSkill,
  onPreview,
  onHighlight,
  onShowInPreview,
  onAddToBase,
}: BaseTailoringProps) {
  const t = useTailorSession({ userId, resumeId, base: doc, initialJob: context.initialJob, tracked: context.tracked, flushAndWait });
  const { session, match, ownProposals, baseMatch, start, built, tailoredMatch, gains, matchReq, proposalsReq } = t;
  const busy = matchReq.run.phase === "running" || proposalsReq.run.phase === "running";
  const ids = useId();
  const router = useRouter();

  // null: automatic (the form is open until there's a match; the lists until there are proposals).
  const [jdOpen, setJdOpen] = useState<boolean | null>(null);
  const [listsOpen, setListsOpen] = useState<boolean | null>(null);
  const showJd = jdOpen ?? !match;
  const showLists = listsOpen ?? !ownProposals;

  const checkButton = useRef<HTMLButtonElement>(null);
  const tailorButton = useRef<HTMLButtonElement>(null);
  const matchHeadingRef = useRef<HTMLHeadingElement>(null);
  const changesHeadingRef = useRef<HTMLHeadingElement>(null);
  // Focus after a request: settled after the commit that renders the heading (see pending-focus.ts),
  // not in a frame queued when the request resolved, which could run before that commit.
  // The job description folds (hidden) in that same commit, so focus never lands on its fold button.
  const [pendingFocus, setPendingFocus] = useState<"match" | "changes" | null>(null);
  useLayoutEffect(() => {
    if (pendingFocus === null) return;
    const left = settlePendingFocus(pendingFocus, (target) => (target === "match" ? matchHeadingRef : changesHeadingRef).current);
    if (left === null) setPendingFocus(null);
    // Re-checked on every commit that can mount a heading: the match card, the proposals, the request ending.
  }, [pendingFocus, match, baseMatch, tailoredMatch, ownProposals, built, matchReq.run.phase, proposalsReq.run.phase]);

  const check = async () => {
    if (await t.check()) {
      setJdOpen(null);
      setListsOpen(null);
      setPendingFocus("match");
    }
  };
  const tailor = async () => {
    if (await t.tailor()) {
      setListsOpen(null);
      setPendingFocus("changes");
    }
  };

  /* "I know this": the student adds a skill they have, in their own words (never the AI's). */
  const [knowTerm, setKnowTerm] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const addKnown = (skill: UserSkill, alsoBase: boolean) => {
    setKnowTerm(null);
    t.addUserSkill(skill);
    let message = `${skill.term} added to your tailored copy.`;
    if (alsoBase) {
      // The base gets the same edits, through the editor (one undo step); the copy has it either way.
      const written = onAddToBase(userSkillEdits(doc, skill), `Added ${skill.term}`);
      message = written ? `${skill.term} added to your tailored copy and your base resume.` : message;
    }
    setAnnouncement(message);
  };
  const skipped = new Set(t.skippedUserSkills);
  const addedByYou = useMemo(
    () => new Set(session.userSkills.filter((u) => !t.skippedUserSkills.includes(u.id)).flatMap((u) => [termKey(u.term), ...(u.jobTerm ? [termKey(u.jobTerm)] : [])])),
    [session.userSkills, t.skippedUserSkills],
  );

  /* The tailored copy in the editor's preview, plus the card being previewed (not accepted yet). */
  const [draft, setDraft] = useState<AcceptedChange | null>(null);
  const byId = useMemo(() => new Map((ownProposals?.suggestions ?? []).map((s) => [s.id, s])), [ownProposals]);
  const draftSuggestion = draft ? byId.get(draft.id) : undefined;
  const previewDoc = useMemo(() => {
    if (!built) return null;
    if (!draft || !draftSuggestion) return built.resume;
    const result = applyResumeEdits(built.resume, [acceptedEdit(draftSuggestion, draft.text)]);
    return result.ok ? result.resume : built.resume;
  }, [built, draft, draftSuggestion]);
  const marks = useMemo(() => {
    const skipped = new Set(built?.skipped ?? []);
    const targets = session.accepted.filter((c) => !skipped.has(c.id)).map((c) => byId.get(c.id)?.target);
    if (draftSuggestion) targets.push(draftSuggestion.target);
    return targets.filter((x): x is NonNullable<typeof x> => Boolean(x)).map((x) => targetFallbacks(x));
  }, [built, session.accepted, byId, draftSuggestion]);
  const stopPreview = useCallback(() => setDraft(null), []);

  const pending = session.accepted.length + session.userSkills.length;
  useEffect(() => {
    onPreview(
      previewDoc ? { resume: previewDoc, marks, pending, previewing: draftSuggestion !== undefined, onStopPreview: stopPreview } : null,
    );
  }, [onPreview, previewDoc, marks, pending, draftSuggestion, stopPreview]);
  useEffect(() => () => onPreview(null), [onPreview]);

  /* Leaving the editor with accepted, unsaved changes asks first (switching modes doesn't: nothing is lost). */
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!t.dirty) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation(); // before next/link's own handler
      setLeaveTo(`${url.pathname}${url.search}${url.hash}`);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [t.dirty]);

  const ready = tailoringReadiness(doc);
  if (!ready.ok && !match) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col items-start gap-3 rounded-xl border bg-card p-4 sm:p-6">
          <span className="flex size-10 items-center justify-center rounded-full bg-muted" aria-hidden>
            <SearchXIcon className="size-5" />
          </span>
          <h2 className="font-heading text-lg font-bold">Nothing to tailor yet</h2>
          <p className="text-sm text-muted-foreground">{ready.message}</p>
          <Button variant="outline" onClick={onEdit}>
            Open Edit
          </Button>
        </div>
        <TailoredCopies copies={context.copies} />
      </div>
    );
  }

  const shown = tailoredMatch ?? baseMatch;
  const missing = shown ? shown.terms.filter((x) => x.group !== "niceToHave" && x.credit === 0).length : 0;
  const have = shown ? shown.terms.filter((x) => x.group !== "niceToHave" && x.credit > 0).length : 0;
  const low = shown ? lowMatch(shown) : null;

  return (
    <div className="flex flex-col gap-6">
      {match && shown ? (
        <section
          aria-labelledby={`${ids}-match`}
          className="flex items-center gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
        >
          {shown.score !== null ? (
            <ScoreRing
              score={shown.score}
              band={matchBand(shown.score)}
              label={MATCH_BAND_LABEL[matchBand(shown.score)]}
              labelBelow
              className="size-20 shrink-0 sm:size-24"
            />
          ) : null}
          <div className="flex min-w-0 flex-col gap-1">
            <h2
              id={`${ids}-match`}
              ref={matchHeadingRef}
              tabIndex={-1}
              className="font-heading text-lg font-bold outline-none"
            >
              Job match
            </h2>
            <p className="text-sm break-words text-muted-foreground">{jobLine(match.job)}</p>
            <p className="text-sm" role="status" aria-live="polite" aria-atomic="true">
              {shown.score === null ? (
                <>
                  <span className="font-semibold">Not enough technical terms to score.</span> This job names fewer than 3
                  skills or tools. The lists below still help.
                </>
              ) : tailoredMatch && baseMatch ? (
                <MatchDelta before={baseMatch.score} after={tailoredMatch.score} />
              ) : (
                <>
                  <span className="sr-only">Job match {shown.score} out of 100. </span>
                  How much of what this job asks for your resume already shows.
                </>
              )}
            </p>
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-2">
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold">
            <TargetIcon className="size-5 shrink-0" aria-hidden />
            Tailor this resume to a job
          </h2>
          <p className="text-sm text-muted-foreground">
            Paste a job description to see how well you match, then review changes that use only what&apos;s already in your
            resume. You get a new copy for that job; this resume stays as it is.
          </p>
        </div>
      )}

      <Fold
        id={`${ids}-jd`}
        title="Edit job description"
        foldable={Boolean(match)}
        open={showJd}
        onToggle={() => setJdOpen(!showJd)}
      >
        <JobForm buttonRef={checkButton} input={session.input} checked={Boolean(match)} busy={busy} onInput={t.setInput} onCheck={check} />
      </Fold>

      <TailorProgress
        title="Checking your match"
        run={matchReq.run}
        rows={MATCH_ROWS}
        hint="Usually 5–15 seconds."
        canCancel={matchReq.canCancel}
        onCancel={matchReq.cancel}
        onClose={matchReq.reset}
        onRetry={check}
        opener={checkButton}
      />
      <TailorProgress
        title="Tailoring your resume"
        run={proposalsReq.run}
        rows={PROPOSAL_ROWS}
        hint="Usually 20–40 seconds."
        canCancel={proposalsReq.canCancel}
        onCancel={proposalsReq.cancel}
        onClose={proposalsReq.reset}
        onRetry={tailor}
        opener={tailorButton}
      />

      {match && shown && matchReq.run.phase !== "running" ? (
        <>
          <Fold
            id={`${ids}-lists`}
            title={`What this job asks for: you have ${have}, missing ${missing}`}
            foldable
            open={showLists}
            onToggle={() => setListsOpen(!showLists)}
          >
            <MatchResult
              match={shown}
              before={tailoredMatch ? (baseMatch ?? undefined) : undefined}
              gains={gains}
              job={match.job}
              headingLevel={3}
              hideScore
              onAdd={onAddSkill}
              onKnow={setKnowTerm}
              addedByYou={addedByYou}
              className="border-0 p-0 shadow-none sm:p-0"
            />
          </Fold>

          {session.userSkills.length > 0 ? (
            <section aria-labelledby={`${ids}-yours`} className="flex flex-col gap-3">
              <h2 id={`${ids}-yours`} className="font-heading text-lg font-bold">
                Added by you
              </h2>
              <ul className="flex flex-col gap-3">
                {session.userSkills.map((u) => (
                  <li key={u.id} className="flex flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground">
                        <UserCheckIcon className="size-3.5" aria-hidden />
                        Added by you
                      </span>
                      <span className="font-medium">{userSkillText(u)}</span>
                      <span className="text-sm text-muted-foreground">
                        {USER_SKILL_LEVEL_LABEL[u.level]} · {userSkillPlace(doc, u)}
                      </span>
                    </div>
                    {u.entry ? <p className="text-sm break-words">{cleanUserLine(u.entry.line)}</p> : null}
                    {skipped.has(u.id) ? (
                      <p className="text-sm text-muted-foreground">
                        That entry is no longer in your resume, so this isn&apos;t in the copy.
                      </p>
                    ) : null}
                    <Button variant="ghost" size="sm" className="self-start" onClick={() => t.removeUserSkill(u.id)}>
                      Remove<span className="sr-only"> {u.term}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {low ? (
            <p className="flex items-start gap-3 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>{lowMatchMessage(low.missing)}</span>
            </p>
          ) : null}

          {ownProposals && built ? (
            <section aria-labelledby={`${ids}-changes`} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <h2
                  id={`${ids}-changes`}
                  ref={changesHeadingRef}
                  tabIndex={-1}
                  className="font-heading text-lg font-bold outline-none"
                >
                  Suggested changes
                </h2>
                <p className="text-sm text-muted-foreground">
                  Accept only what&apos;s true for you, or edit it first. They go into a new copy for this job; this resume
                  stays as it is.
                </p>
              </div>
              <TailorCards
                base={start}
                tailored={built.resume}
                skipped={built.skipped}
                suggestions={ownProposals.suggestions}
                dropped={ownProposals.dropped}
                accepted={session.accepted}
                declined={session.declined}
                draftId={draftSuggestion ? draft!.id : null}
                onDraft={setDraft}
                onAccept={t.accept}
                onUndo={t.undo}
                onDecline={t.decline}
                onRestore={t.restore}
                onHighlight={onHighlight}
                onShowInPreview={onShowInPreview}
              />
              <FilteredDebug debug={t.debug} />
            </section>
          ) : (
            <TailorAction
              hasProposals={false}
              buttonRef={tailorButton}
              usage={context.usage}
              disabled={busy}
              onTailor={tailor}
            />
          )}
        </>
      ) : null}

      <TailoredCopies copies={context.copies} />

      <KnowSkillDialog
        term={knowTerm}
        resume={doc}
        extraction={match?.extraction ?? null}
        onClose={() => setKnowTerm(null)}
        onAdd={addKnown}
      />
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <AppDialog alert size="sm" open={leaveTo !== null} onOpenChange={(open) => !open && setLeaveTo(null)}>
        <AppDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <AlertDialogDescription>
            You&apos;ve accepted {session.accepted.length === 1 ? "1 change" : `${session.accepted.length} changes`} but
            haven&apos;t saved the tailored resume yet. They stay in this tab if you come back, but closing it loses them.
          </AlertDialogDescription>
        </AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel>Keep tailoring</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              const to = leaveTo;
              setLeaveTo(null);
              if (to) router.push(to);
            }}
          >
            Leave
          </AlertDialogAction>
        </AppDialogFooter>
      </AppDialog>

      {match && built && baseMatch && tailoredMatch ? (
        <SaveTailored
          base={doc}
          tailored={built.resume}
          applied={t.applied}
          job={match.job}
          baseMatch={baseMatch}
          tailoredMatch={tailoredMatch}
          gains={gains}
          saving={t.saving}
          error={t.saveError}
          onSave={() => void t.save()}
        />
      ) : null}
    </div>
  );
}

/** A part of the panel that folds away once it's done its job; always open while not `foldable`. */
function Fold({
  id,
  title,
  foldable,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  foldable: boolean;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  if (!foldable) return <div className="rounded-xl border bg-card p-4 shadow-xs sm:p-5">{children}</div>;
  return (
    <div className="rounded-xl border bg-card shadow-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-4 py-2 text-left text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none sm:px-5"
      >
        {title}
        <ChevronDownIcon className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="border-t p-4 sm:p-5">
        {children}
      </div>
    </div>
  );
}
