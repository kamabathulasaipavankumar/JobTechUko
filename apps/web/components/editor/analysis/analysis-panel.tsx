"use client";

import {
  ATS_BAND_LABEL,
  editStatus,
  formatResetDate,
  hashResumeContent,
  invertEdit,
  scoreResume,
  type AtsTarget,
  type Resume,
  type ResumeEdit,
  type StoredAnalysis,
} from "@resumora/shared";
import { ArrowRightIcon, CircleAlertIcon, LoaderCircleIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { useDeferredValue, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { analyzeResume } from "@/app/(app)/resume/[id]/analysis-actions";
import { ChangeProposalCard } from "@/components/proposals/change-proposal-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { getEditorSection, type EditorSectionKey } from "../sections";
import { locationLabel } from "./locations";

/** What the editor's applyEdits returns. */
export type ApplyOutcome =
  | { ok: true }
  | { ok: false; kind: "blocked"; sections: string[] }
  | { ok: false; kind: "failed"; message: string };

/**
 * Analysis view: the free rule-based ATS score (live as the student types)
 * and AI feedback (metered). AI proposals become change cards; accepting one
 * goes through the editor (applyEdits -> form reset -> autosave), never the server.
 */
export function AnalysisPanel({
  resumeId,
  doc,
  invalid,
  initialAnalysis,
  analysisUsage,
  nextReset,
  flushAndWait,
  applyEdits,
  goTo,
}: {
  resumeId: string;
  doc: Resume;
  invalid: ReadonlySet<EditorSectionKey>;
  initialAnalysis: StoredAnalysis | null;
  /** Analyses used/limit this month (null if usage couldn't load). */
  analysisUsage: { used: number; limit: number } | null;
  nextReset: string;
  flushAndWait: () => Promise<boolean>;
  applyEdits: (edits: ResumeEdit[]) => ApplyOutcome;
  goTo: (target: AtsTarget) => void;
}) {
  const deferred = useDeferredValue(doc);
  const ats = useMemo(() => scoreResume(deferred), [deferred]);
  const [showAllTips, setShowAllTips] = useState(false);

  const [analysis, setAnalysis] = useState<StoredAnalysis | null>(initialAnalysis);
  const [used, setUsed] = useState(analysisUsage?.used ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set());
  const [showDeclined, setShowDeclined] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const listRef = useRef<HTMLDivElement>(null);

  const outdated = analysis ? hashResumeContent(doc) !== analysis.hash : false;
  const left = analysisUsage && used !== null ? Math.max(0, analysisUsage.limit - used) : null;

  function runAnalysis() {
    setError(null);
    setAnnouncement("Getting AI feedback…");
    startTransition(async () => {
      // The server analyzes the SAVED resume: save the newest edits first.
      if (!(await flushAndWait())) {
        setError("Couldn't save your latest changes, so they can't be analyzed yet. Check your connection and try again.");
        setAnnouncement("");
        return;
      }
      const result = await analyzeResume(resumeId);
      if (result.ok) {
        setAnalysis(result.analysis);
        setDeclined(new Set());
        setUsed((u) => (u === null ? u : u + 1));
        setAnnouncement(`AI feedback is ready with ${result.analysis.suggestions.length} suggested changes.`);
      } else {
        setError(result.error);
        setAnnouncement("");
      }
    });
  }

  const blockedReason = (edit: ResumeEdit) => {
    const key = edit.target.section as EditorSectionKey;
    return invalid.has(key)
      ? `Fix the highlighted fields in ${getEditorSection(key).label} before applying this change.`
      : undefined;
  };

  function focusNextCard(fromId: string) {
    requestAnimationFrame(() => {
      const cards = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-proposal-id]") ?? [])];
      const i = cards.findIndex((c) => c.dataset.proposalId === fromId);
      const next = cards.slice(i + 1).find((c) => c.querySelector("button:not([disabled])"));
      (next?.querySelector<HTMLElement>("button:not([disabled])") ?? listRef.current?.querySelector<HTMLElement>("h3"))?.focus();
    });
  }

  function reportFailure(outcome: Exclude<ApplyOutcome, { ok: true }>) {
    if (outcome.kind === "blocked") {
      toast.error(`Fix the highlighted fields in ${outcome.sections.join(" and ")} first, then apply the change.`);
    } else {
      toast.error(outcome.message);
    }
  }

  function accept(edit: ResumeEdit, text: string) {
    const applied = { ...edit, after: edit.op === "remove" ? edit.after : text } as ResumeEdit;
    const outcome = applyEdits([applied]);
    if (!outcome.ok) return reportFailure(outcome);
    setAnnouncement("Change applied.");
    toast.success("Change applied", {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => {
          const undo = applyEdits([invertEdit(applied)]);
          if (!undo.ok) reportFailure(undo);
          else setAnnouncement("Change undone.");
        },
      },
    });
    focusNextCard(edit.id);
  }

  function decline(edit: ResumeEdit) {
    setDeclined((prev) => new Set(prev).add(edit.id));
    setAnnouncement("Suggestion declined.");
    focusNextCard(edit.id);
  }

  const suggestions = analysis?.suggestions ?? [];
  const statuses = new Map(suggestions.map((s) => [s.id, editStatus(doc, s)]));
  const actionable = suggestions.filter((s) => statuses.get(s.id) === "pending" && !declined.has(s.id) && !blockedReason(s));
  const visible = suggestions.filter((s) => showDeclined || !declined.has(s.id));

  function acceptAll() {
    const outcome = applyEdits(actionable);
    if (!outcome.ok) return reportFailure(outcome);
    setAnnouncement(`${actionable.length} changes applied.`);
    const applied = actionable;
    toast.success(`${applied.length} changes applied`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () => {
          const undo = applyEdits(applied.map(invertEdit).reverse());
          if (!undo.ok) reportFailure(undo);
        },
      },
    });
  }

  const tips = showAllTips ? ats.suggestions : ats.suggestions.slice(0, 6);

  return (
    <div className="flex flex-col gap-6" ref={listRef}>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* ------------------------------------------------ Rule-based score */}
      <section aria-labelledby="ats-heading" className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="ats-heading" tabIndex={-1} className="font-heading text-base font-semibold outline-none">
              ATS score
            </h3>
            <p className="text-sm text-muted-foreground">Free, updates as you type.</p>
          </div>
          <p className="text-right">
            <span className="font-heading text-3xl font-bold tabular-nums">{ats.score}</span>
            <span className="text-sm text-muted-foreground">/100</span>
            <span className="block text-xs font-semibold">{ATS_BAND_LABEL[ats.band]}</span>
          </p>
        </div>
        <ul className="flex flex-col gap-2">
          {ats.categories.map((c) => (
            <li key={c.key} className="flex flex-col gap-1">
              <div className="flex justify-between text-sm">
                <span>{c.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {c.score}/{c.max}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <div className="h-full rounded-full bg-primary" style={{ width: `${(c.score / c.max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
        {ats.suggestions.length > 0 ? (
          <div className="flex flex-col gap-2">
            <h4 className="text-sm font-semibold">How to improve</h4>
            <ul className="flex flex-col divide-y rounded-lg border">
              {tips.map((tip) => (
                <li key={tip.id}>
                  <button
                    type="button"
                    onClick={() => goTo(tip.target)}
                    className="flex min-h-11 w-full cursor-pointer items-start gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block">{tip.message}</span>
                      <span className="block text-xs text-muted-foreground">
                        {severityLabel(tip.severity)} · {locationLabel(doc, tip.target)}
                      </span>
                    </span>
                    <ArrowRightIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="sr-only">Go to field</span>
                  </button>
                </li>
              ))}
            </ul>
            {ats.suggestions.length > tips.length || showAllTips ? (
              <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowAllTips((v) => !v)}>
                {showAllTips ? "Show fewer" : `Show all ${ats.suggestions.length}`}
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="text-sm text-success">Nothing to fix. Nice work.</p>
        )}
      </section>

      {/* ------------------------------------------------------ AI feedback */}
      <section aria-labelledby="ai-feedback-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 id="ai-feedback-heading" className="flex items-center gap-2 font-heading text-base font-semibold">
            <SparklesIcon className="size-4 text-primary" aria-hidden />
            AI feedback
          </h3>
          <p className="text-sm text-muted-foreground">
            Suggestions only rephrase what you wrote. Nothing changes until you accept it.
            {left !== null ? ` ${left} of ${analysisUsage!.limit} AI analyses left this month (resets ${formatResetDate(nextReset)}).` : ""}
          </p>
        </div>

        {!analysis && !pending ? (
          <Button onClick={runAnalysis} className="self-start" disabled={left === 0}>
            <SparklesIcon data-icon="inline-start" aria-hidden />
            Get AI feedback
          </Button>
        ) : null}

        {analysis && outdated && !pending ? (
          <div className="flex flex-col gap-3 rounded-xl border border-input bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold">Outdated</span>: your resume changed since this feedback.
              </span>
            </p>
            <Button variant="outline" onClick={runAnalysis} disabled={left === 0} className="w-full sm:w-auto">
              <RefreshCwIcon data-icon="inline-start" aria-hidden />
              Re-analyze
            </Button>
          </div>
        ) : null}

        {pending ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
              Reading your resume…
            </p>
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/40 p-4 text-sm">
            <p className="text-destructive">{error}</p>
            {left !== 0 ? (
              <Button variant="outline" size="sm" className="self-start" onClick={runAnalysis}>
                Try again
              </Button>
            ) : null}
          </div>
        ) : null}

        {analysis && !pending ? (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
              <p>{analysis.summary}</p>
              <FeedbackList title="Strengths" items={analysis.strengths} />
              <FeedbackList title="Gaps" items={analysis.gaps} />
              {analysis.sections.length ? (
                <div className="flex flex-col gap-1">
                  <h4 className="font-semibold">By section</h4>
                  <ul className="flex flex-col gap-1.5">
                    {analysis.sections.map((s) => (
                      <li key={s.section}>
                        <span className="font-medium">{getEditorSection(s.section as EditorSectionKey).label}:</span>{" "}
                        <span className="text-muted-foreground">{s.feedback}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {analysis.dropped > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {analysis.dropped} {analysis.dropped === 1 ? "suggestion was" : "suggestions were"} left out because
                  {analysis.dropped === 1 ? " it" : " they"} added facts that aren&apos;t in your resume.
                </p>
              ) : null}
            </div>

            {suggestions.length > 0 ? (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold">Suggested changes ({suggestions.length})</h4>
                  {actionable.length > 1 ? (
                    <Button variant="outline" size="sm" onClick={acceptAll}>
                      Accept all ({actionable.length})
                    </Button>
                  ) : null}
                </div>
                {visible.map((edit) => (
                  <div key={edit.id} data-proposal-id={edit.id} className={cn(declined.has(edit.id) && "opacity-60")}>
                    <ChangeProposalCard
                      location={locationLabel(doc, edit.target)}
                      op={edit.op}
                      before={edit.before}
                      after={edit.after}
                      reason={edit.reason}
                      status={statuses.get(edit.id) ?? "stale"}
                      blockedReason={blockedReason(edit)}
                      onAccept={(text) => accept(edit, text)}
                      onDecline={() => decline(edit)}
                    />
                  </div>
                ))}
                {declined.size > 0 ? (
                  <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowDeclined((v) => !v)}>
                    {showDeclined ? "Hide declined" : `Show declined (${declined.size})`}
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No specific changes suggested this time.</p>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}

function FeedbackList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <h4 className="font-semibold">{title}</h4>
      <ul className="ml-5 list-disc text-muted-foreground">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function severityLabel(severity: "high" | "medium" | "low") {
  return severity === "high" ? "Important" : severity === "medium" ? "Recommended" : "Nice to have";
}
