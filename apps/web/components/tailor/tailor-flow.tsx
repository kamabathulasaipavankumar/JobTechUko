"use client";

import {
  type AcceptedChange,
  buildTailored,
  type JobExtraction,
  jobRole,
  matchGains,
  matchJob,
  parseMatchEvent,
  parseProposalsEvent,
  type Resume,
  type TailorJob,
} from "@jobtechuko/shared";
import { ArrowLeftIcon, CheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { toast } from "sonner";
import { createTailoredResume } from "@/app/(app)/resume/[id]/tailor/actions";
import { PageHeader } from "@/components/layout/page-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { MatchStep, type TailorUsage } from "./match-step";
import { SaveStep } from "./save-step";
import { TailorStep } from "./tailor-step";
import {
  TAILOR_STEPS,
  clearSession,
  emptySession,
  parseSession,
  readSessionRaw,
  sessionKey,
  writeSession,
  type TailorSession,
  type TailorStep as Step,
} from "./tailor-session";
import { useTailorRequest } from "./use-tailor-request";

const STEP_LABEL: Record<Step, string> = { match: "Match", tailor: "Tailor", save: "Save" };
const noSubscribe = () => () => {};

/** A job opened from elsewhere (`?job=`: Re-tailor, View job): its match is shown without an AI call. */
export type InitialJob = { job: TailorJob; extraction: JobExtraction; description: string };

/**
 * The Tailor page: Match → Tailor → Save for one base resume. The state lives
 * in sessionStorage (this tab), so a reload keeps a match and the proposals a
 * tailoring already paid for. The base is never written; Save creates a new
 * resume. Leaving with accepted, unsaved changes asks first.
 */
export function TailorFlow({
  userId,
  resumeId,
  resumeTitle,
  resume,
  usage,
  initialJob,
}: {
  userId: string;
  resumeId: string;
  resumeTitle: string;
  resume: Resume;
  usage: TailorUsage | null;
  initialJob: InitialJob | null;
}) {
  const router = useRouter();
  const key = sessionKey(userId, resumeId);
  const raw = useSyncExternalStore(
    noSubscribe,
    () => readSessionRaw(key),
    () => null,
  );
  const restored = useMemo(() => parseSession(raw), [raw]);
  const seed = useMemo<TailorSession>(() => {
    if (initialJob && restored?.match?.job.id !== initialJob.job.id) {
      return {
        ...emptySession({ description: initialJob.description, title: jobRole(initialJob.job) ?? "", company: initialJob.job.company ?? "" }),
        match: { job: initialJob.job, extraction: initialJob.extraction, reused: true },
      };
    }
    return restored ?? emptySession();
  }, [initialJob, restored]);
  // undefined: nothing changed in this visit yet, so the restored (or seeded) session is the state.
  const [current, setCurrent] = useState<TailorSession | undefined>(undefined);
  const session = current ?? seed;

  const update = useCallback(
    (change: (s: TailorSession) => TailorSession) => {
      setCurrent((previous) => {
        const next = change(previous ?? seed);
        writeSession(key, next);
        return next;
      });
    },
    [key, seed],
  );

  const matchReq = useTailorRequest(parseMatchEvent);
  const proposalsReq = useTailorRequest(parseProposalsEvent);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const savedRef = useRef(false);

  const { match, proposals } = session;
  const extraction = match?.extraction ?? null;
  const ownProposals = match && proposals?.jobId === match.job.id ? proposals : null;
  const baseMatch = useMemo(() => (extraction ? matchJob(resume, extraction) : null), [resume, extraction]);
  const built = useMemo(
    () => (ownProposals ? buildTailored(resume, ownProposals.suggestions, session.accepted) : null),
    [resume, ownProposals, session.accepted],
  );
  const tailoredMatch = useMemo(() => (built && extraction ? matchJob(built.resume, extraction) : null), [built, extraction]);
  const gains = useMemo(() => (baseMatch && tailoredMatch ? matchGains(baseMatch, tailoredMatch) : []), [baseMatch, tailoredMatch]);
  const applied = built?.applied.length ?? 0;

  // A step can only be shown when what it needs exists (a reload, a new match).
  const reachable = (s: Step) => s === "match" || (s === "tailor" && Boolean(ownProposals)) || (s === "save" && applied > 0);
  const step: Step = reachable(session.step) ? session.step : reachable("tailor") ? "tailor" : "match";
  const go = (s: Step) => update((prev) => ({ ...prev, step: s }));

  // Each step change moves focus to the new step's heading (and so scrolls to it).
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step]);

  // Accepted but not saved: the browser asks before closing the tab.
  const dirty = session.accepted.length > 0 && !saving;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (savedRef.current) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const check = async () => {
    proposalsReq.reset();
    const { description, title, company } = session.input;
    const done = await matchReq.start("/api/tailor/match", {
      resumeId,
      description,
      title: title.trim() || undefined,
      company: company.trim() || undefined,
    });
    if (!done) return;
    update((prev) => {
      const same = prev.proposals?.jobId === done.job.id;
      return {
        ...prev,
        step: "match",
        match: { job: done.job, extraction: done.extraction, reused: done.reused },
        proposals: same ? prev.proposals : null,
        accepted: same ? prev.accepted : [],
        declined: same ? prev.declined : [],
      };
    });
  };

  const tailor = async () => {
    if (!match) return;
    if (ownProposals) return go("tailor");
    const done = await proposalsReq.start("/api/tailor/proposals", { resumeId, jobId: match.job.id });
    if (!done) return;
    update((prev) => ({
      ...prev,
      step: "tailor",
      proposals: { jobId: match.job.id, suggestions: done.suggestions, dropped: done.dropped },
      accepted: [],
      declined: [],
    }));
    router.refresh(); // the header's usage pill and "N left"
  };

  const accept = (change: AcceptedChange) =>
    update((prev) => ({
      ...prev,
      accepted: [...prev.accepted.filter((c) => c.id !== change.id), change],
      declined: prev.declined.filter((id) => id !== change.id),
    }));
  const undo = (id: string) => update((prev) => ({ ...prev, accepted: prev.accepted.filter((c) => c.id !== id) }));
  const decline = (id: string) =>
    update((prev) => ({
      ...prev,
      accepted: prev.accepted.filter((c) => c.id !== id),
      declined: prev.declined.includes(id) ? prev.declined : [...prev.declined, id],
    }));
  const restore = (id: string) => update((prev) => ({ ...prev, declined: prev.declined.filter((d) => d !== id) }));

  const save = async () => {
    if (!match || !built) return;
    setSaving(true);
    setSaveError(null);
    const result = await createTailoredResume({ baseId: resumeId, jobId: match.job.id, data: built.resume });
    if (!result.ok) {
      setSaveError(result.error);
      setSaving(false);
      return;
    }
    savedRef.current = true;
    clearSession(key);
    toast.success("Tailored resume saved. Your base resume is unchanged.");
    router.push(`/resume/${result.id}`);
  };

  const backHref = `/resume/${resumeId}`;
  const leave = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!dirty || savedRef.current) return;
    event.preventDefault();
    setLeaveTo(backHref);
  };

  const addHref = `/resume/${resumeId}?view=edit&section=skills`;
  const stepIndex = TAILOR_STEPS.indexOf(step);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={backHref}
        onClick={leave}
        className="-ml-2 inline-flex min-h-11 items-center gap-2 self-start rounded-md px-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ArrowLeftIcon className="size-4" aria-hidden />
        Back to your resume
      </Link>
      <PageHeader
        title="Tailor to a job"
        description={
          <>
            Base resume: <span className="font-medium text-foreground">{resumeTitle}</span>
          </>
        }
      />

      <nav aria-label="Tailoring steps">
        <ol className="grid grid-cols-3 gap-2">
          {TAILOR_STEPS.map((s, i) => {
            const state = i < stepIndex ? "done" : i === stepIndex ? "current" : "upcoming";
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => go(s)}
                  disabled={s === step || !reachable(s)}
                  aria-current={s === step ? "step" : undefined}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2 rounded-xl border px-2 text-left text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none sm:px-3",
                    state === "current" && "border-primary bg-accent text-accent-foreground",
                    state === "done" && "hover:bg-muted",
                    state === "upcoming" && "text-muted-foreground",
                    "disabled:cursor-default",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      state === "current" && "bg-primary text-primary-foreground",
                      state === "done" && "bg-success text-success-foreground",
                      state === "upcoming" && "border border-input",
                    )}
                    aria-hidden
                  >
                    {state === "done" ? <CheckIcon className="size-3.5" /> : i + 1}
                  </span>
                  <span>{STEP_LABEL[s]}</span>
                  <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (current step)" : ""}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {step === "match" ? (
        <MatchStep
          session={session}
          baseMatch={baseMatch}
          headingRef={headingRef}
          matchRun={matchReq.run}
          proposalsRun={proposalsReq.run}
          canCancelMatch={matchReq.canCancel}
          canCancelProposals={proposalsReq.canCancel}
          usage={usage}
          addHref={addHref}
          onInput={(input) => update((prev) => ({ ...prev, input: { ...prev.input, ...input } }))}
          onCheck={check}
          onCancelMatch={matchReq.cancel}
          onTailor={tailor}
          onCancelProposals={proposalsReq.cancel}
        />
      ) : null}

      {step === "tailor" && match && ownProposals && built && baseMatch && tailoredMatch ? (
        <TailorStep
          base={resume}
          tailored={built.resume}
          skipped={built.skipped}
          suggestions={ownProposals.suggestions}
          dropped={ownProposals.dropped}
          accepted={session.accepted}
          declined={session.declined}
          job={match.job}
          baseMatch={baseMatch}
          tailoredMatch={tailoredMatch}
          gains={gains}
          headingRef={headingRef}
          addHref={addHref}
          onAccept={accept}
          onUndo={undo}
          onDecline={decline}
          onRestore={restore}
          onBack={() => go("match")}
          onContinue={() => go("save")}
        />
      ) : null}

      {step === "save" && match && built && baseMatch && tailoredMatch ? (
        <SaveStep
          base={resume}
          tailored={built.resume}
          job={match.job}
          baseMatch={baseMatch}
          tailoredMatch={tailoredMatch}
          gains={gains}
          headingRef={headingRef}
          saving={saving}
          error={saveError}
          onBack={() => go("tailor")}
          onSave={save}
        />
      ) : null}

      <AlertDialog open={leaveTo !== null} onOpenChange={(open) => !open && setLeaveTo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
            <AlertDialogDescription>
              You&apos;ve accepted {session.accepted.length === 1 ? "1 change" : `${session.accepted.length} changes`} but haven&apos;t
              saved the tailored resume yet. They stay in this tab if you come back, but closing it loses them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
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
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
