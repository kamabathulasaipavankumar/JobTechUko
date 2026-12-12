"use client";

import {
  ATS_RULE_HELP,
  applyResumeEdits,
  atsTipKey,
  editStatus,
  formatResetDate,
    hashResumeContent,
  hasPlaceholder,
  isTextEdit,
  scoreResume,
  type AtsSuggestion,
  type AtsTarget,
  type Resume,
  type StoredAnalysis,
  type StoredSuggestion,
  type TextSuggestion,
  type SuggestionPriority,
  type TargetLike,
} from "@jobtechuko/shared";
import { ChevronDownIcon, CircleAlertIcon, LayoutTemplateIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { ProposalDiff } from "@/components/proposals/proposal-diff";
import { SuggestionCard, type SuggestionStatus } from "@/components/proposals/suggestion-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getEditorSection, type EditorSectionKey } from "../sections";
import { AnalyzingDialog } from "./analyzing-dialog";
import { locationLabel } from "./locations";
import { ScoreRing } from "./score-ring";
import { useAnalysisRun } from "./use-analysis-run";

/** The suggestion with the student's text (a removal has none). */
const withText = (s: TextSuggestion, text: string) => (s.op === "remove" ? s : ({ ...s, after: text } as TextSuggestion));

const PRIORITY_ORDER: Record<SuggestionPriority, number> = { high: 0, medium: 1, low: 2 };
/** Re-scoring is cheap, but bounded anyway. */
const MAX_RESCORES = 8;

type Card =
  | { kind: "ai"; key: string; priority: SuggestionPriority; points: number; status: SuggestionStatus; suggestion: TextSuggestion; declined: boolean }
  | { kind: "rule"; key: string; priority: SuggestionPriority; points: 0; status: SuggestionStatus; tip: AtsSuggestion };

/**
 * Analysis mode (Step 2.4b): the free rule-based score as a ring, then one
 * list of suggestion cards (rule tips and AI suggestions) with Active / Fixed
 * tabs, sorted by priority.
 * - "Fix" on a rule tip jumps to the field (Edit mode).
 * - "Fix with AI" shows the AI change as a DRAFT in the preview (`onDraft`);
 *   the draft toolbar's Accept changes the document (B1, one undo step).
 * - "Accept" on a card applies it at once (`onAccept`, also B1 and one undo
 *   step), with the student's text: placeholders filled in, or edited freely.
 *   The student's version is what the card then counts as "Fixed".
 * - "+N pts" appears only when re-scoring the resume with that change applied
 *   actually raises the score.
 * - Hover / focus / tap highlights the exact target in the preview.
 */
export function AnalysisMode({
  resumeId,
  doc,
  invalid,
  initialAnalysis,
  analysisUsage,
  nextReset,
  flushAndWait,
  goTo,
  draftIds,
  onDraft,
  onAccept,
  editRequest,
  onHighlight,
  onShowInPreview,
  onOpenTemplates,
  onAnalysisDone,
}: {
  resumeId: string;
  doc: Resume;
  invalid: ReadonlySet<EditorSectionKey>;
  initialAnalysis: StoredAnalysis | null;
  /** Analyses used/limit this month (null if usage couldn't load). */
  analysisUsage: { used: number; limit: number } | null;
  nextReset: string;
  flushAndWait: () => Promise<boolean>;
  goTo: (target: AtsTarget) => void;
  /** Ids of AI suggestions currently shown as a draft. */
  draftIds: ReadonlySet<string>;
  /** Show these AI changes as a draft in the preview. */
  onDraft: (edits: StoredSuggestion[]) => void;
  /** Apply this AI change now (with the student's text). Returns false if it couldn't be applied. */
  onAccept: (edit: StoredSuggestion) => boolean;
  /** A click on a draft in the preview: open that suggestion's editor. */
  editRequest: { id: string; n: number } | null;
  onHighlight: (target: TargetLike | null, from: HTMLElement | null) => void;
  onShowInPreview: (target: TargetLike) => void;
  onOpenTemplates: () => void;
  onAnalysisDone: (analysis: StoredAnalysis) => void;
}) {
  const deferred = useDeferredValue(doc);
  const ats = useMemo(() => scoreResume(deferred), [deferred]);

  const [analysis, setAnalysis] = useState<StoredAnalysis | null>(initialAnalysis);
  const [used, setUsed] = useState(analysisUsage?.used ?? null);
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set());
  // The student's own version of a suggestion (filled in or edited), by id: once
  // the resume holds it, that card is "Fixed", not "This part changed".
  const [mine, setMine] = useState<ReadonlyMap<string, string>>(new Map());
  const [showDeclined, setShowDeclined] = useState(false);
  const [tab, setTab] = useState<"active" | "fixed">("active");
  const [announcement, setAnnouncement] = useState("");
  // Rule tips seen when the mode opened (or since the last analysis): one that's gone now is "Fixed".
  const [baseline, setBaseline] = useState<ReadonlyMap<string, AtsSuggestion>>(
    () => new Map(scoreResume(doc).suggestions.map((t) => [atsTipKey(t), t])),
  );

  const { run, start, cancel, canCancel, dismissError } = useAnalysisRun({
    resumeId,
    flushAndWait,
    onDone: useCallback(
      (result: StoredAnalysis) => {
        setAnalysis(result);
        setDeclined(new Set());
        setMine(new Map());
        setUsed((u) => (u === null ? u : u + 1));
        setTab("active");
        setBaseline((prev) => new Map([...prev, ...scoreResume(doc).suggestions.map((t) => [atsTipKey(t), t] as const)]));
        setAnnouncement(`AI feedback is ready with ${result.suggestions.length} suggested changes.`);
        onAnalysisDone(result);
      },
      [doc, onAnalysisDone],
    ),
  });

  const cancelRun = useCallback(() => {
    cancel();
    toast("Cancelled", { description: "Nothing is used from your monthly allowance unless the AI had already answered." });
  }, [cancel]);

  const outdated = analysis ? hashResumeContent(doc) !== analysis.hash : false;
  const left = analysisUsage && used !== null ? Math.max(0, analysisUsage.limit - used) : null;
  const toEighty = Math.max(0, 80 - ats.score);

  const blockedReason = useCallback(
    (s: StoredSuggestion) => {
      const key = s.target.section as EditorSectionKey;
      return invalid.has(key) ? `Fix the highlighted fields in ${getEditorSection(key).label} first.` : undefined;
    },
    [invalid],
  );

  // "+N pts": re-score the resume with each pending AI change applied (honest: no estimate).
  const points = useMemo(() => {
    const gains = new Map<string, number>();
    for (const s of (analysis?.suggestions ?? []).slice(0, MAX_RESCORES)) {
      if (editStatus(deferred, s) !== "pending") continue;
      const applied = applyResumeEdits(deferred, [s]);
      if (applied.ok) gains.set(s.id, scoreResume(applied.resume).score - ats.score);
    }
    return gains;
  }, [analysis, deferred, ats.score]);

  const cards = useMemo(() => {
    // The analysis only stores text suggestions (a reorder comes from tailoring only).
    const ai: Card[] = (analysis?.suggestions ?? []).filter(isTextEdit).map((s) => {
      const own = mine.get(s.id);
      const state = own !== undefined && editStatus(doc, withText(s, own)) === "applied" ? "applied" : editStatus(doc, s);
      const status: SuggestionStatus =
        state === "applied" ? "fixed" : state === "stale" ? "stale" : draftIds.has(s.id) ? "draft" : "pending";
      return { kind: "ai", key: `ai:${s.id}`, priority: s.priority ?? "medium", points: points.get(s.id) ?? 0, status, suggestion: s, declined: declined.has(s.id) };
    });
    const current = new Map(ats.suggestions.map((t) => [atsTipKey(t), t]));
    const rules: Card[] = [
      ...[...current].map(([key, tip]) => ({ kind: "rule" as const, key, priority: tip.severity, points: 0 as const, status: "pending" as const, tip })),
      ...[...baseline].filter(([key]) => !current.has(key)).map(([key, tip]) => ({ kind: "rule" as const, key, priority: tip.severity, points: 0 as const, status: "fixed" as const, tip })),
    ];
    const sort = (a: Card, b: Card) =>
      PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority] || b.points - a.points || (a.kind === "ai" ? -1 : 1) - (b.kind === "ai" ? -1 : 1);
    const all = [...ai, ...rules];
    return {
      active: all.filter((c) => c.status !== "fixed" && !(c.kind === "ai" && c.declined && !showDeclined)).sort(sort),
      fixed: all.filter((c) => c.status === "fixed").sort(sort),
    };
  }, [analysis, ats.suggestions, baseline, declined, doc, draftIds, mine, points, showDeclined]);

  const actionableAi = cards.active.filter(
    (c): c is Extract<Card, { kind: "ai" }> =>
      c.kind === "ai" &&
      c.status === "pending" &&
      !c.declined &&
      !blockedReason(c.suggestion) &&
      // A suggestion with a blank to fill ("[X]%") needs the student first: never in a bulk draft.
      !hasPlaceholder(c.suggestion.after),
  );
  const list = tab === "active" ? cards.active : cards.fixed;
  const firstAiKey = cards.active.find((c) => c.kind === "ai" && c.status === "pending")?.key;

  const remember = (s: TextSuggestion, text: string) => {
    if (s.op !== "remove" && text !== s.after) setMine((prev) => new Map(prev).set(s.id, text));
  };

  function fixWithAi(s: TextSuggestion, text: string) {
    remember(s, text);
    onDraft([withText(s, text)]);
  }

  function accept(s: TextSuggestion, text: string) {
    if (onAccept(withText(s, text))) remember(s, text);
  }

  function decline(s: TextSuggestion) {
    setDeclined((prev) => new Set(prev).add(s.id));
    setAnnouncement("Suggestion declined.");
    onHighlight(null, null);
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {/* ------------------------------------------------------ Score */}
      <section aria-labelledby="ats-heading" data-tour="ats-score" className="flex flex-col gap-4 rounded-xl border bg-card p-4">
        <div className="flex items-center gap-4">
          <ScoreRing score={ats.score} band={ats.band} />
          <div className="flex min-w-0 flex-col gap-1">
            <h3 id="ats-heading" tabIndex={-1} className="font-heading text-base font-semibold outline-none">
              ATS score
            </h3>
            <p className="text-sm font-medium">
              {toEighty > 0 ? `${toEighty} ${toEighty === 1 ? "point" : "points"} to reach 80+` : "Strong: keep it up."}
            </p>
            <p className="text-sm text-muted-foreground">Free, updates as you type.</p>
          </div>
        </div>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium [&::-webkit-details-marker]:hidden">
            <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            Score breakdown
          </summary>
          <ul className="mt-2 flex flex-col gap-2">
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
        </details>
      </section>

      {/* ------------------------------------------------------ AI feedback */}
      <section aria-labelledby="ai-feedback-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h3 id="ai-feedback-heading" className="flex items-center gap-2 font-heading text-base font-semibold">
            <SparklesIcon className="size-4 text-primary" aria-hidden />
            AI feedback
          </h3>
          <p className="text-sm text-muted-foreground">
            Suggestions only rephrase what you wrote, keeping every skill, tool and number. Nothing changes until you accept it.
            {left !== null ? ` ${left} of ${analysisUsage!.limit} AI analyses left this month (resets ${formatResetDate(nextReset)}).` : ""}
          </p>
        </div>

        {!analysis ? (
          <Button variant="outline" onClick={start} className="self-start" disabled={left === 0 || run.phase === "running"}>
            <SparklesIcon data-icon="inline-start" aria-hidden />
            Get AI feedback
          </Button>
        ) : outdated ? (
          <div className="flex flex-col gap-3 rounded-xl border border-input bg-muted p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm">
              <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <span className="font-semibold">Outdated</span>: your resume changed since this feedback.
              </span>
            </p>
            <Button variant="outline" onClick={start} disabled={left === 0 || run.phase === "running"} className="w-full sm:w-auto">
              <RefreshCwIcon data-icon="inline-start" aria-hidden />
              Re-analyze
            </Button>
          </div>
        ) : null}

        {analysis ? (
          <details className="group rounded-xl border bg-card p-4 text-sm" open>
            <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 font-semibold [&::-webkit-details-marker]:hidden">
              <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
              AI overview
            </summary>
            <div className="mt-2 flex flex-col gap-3">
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
                  {analysis.dropped} {analysis.dropped === 1 ? "suggestion was" : "suggestions were"} left out because{" "}
                  {analysis.dropped === 1 ? "it" : "they"} would have added or removed facts.
                </p>
              ) : null}
            </div>
          </details>
        ) : null}
      </section>

      {/* ------------------------------------------------------ Quick actions */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold">Quick actions</h3>
        <div className="flex flex-wrap gap-2">
          {["Make it one page", "Strengthen my summary", "Add numbers to my bullets"].map((label) => (
            <span
              key={label}
              aria-disabled="true"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed px-3 text-xs text-muted-foreground"
            >
              {label}
              <span className="font-semibold">· Coming with Chat</span>
            </span>
          ))}
          <Button variant="outline" size="sm" className="rounded-full" onClick={onOpenTemplates}>
            <LayoutTemplateIcon data-icon="inline-start" aria-hidden />
            Try another template
          </Button>
        </div>
      </div>

      {/* ------------------------------------------------------ Suggestions */}
      <section aria-labelledby="suggestions-heading" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="suggestions-heading" className="font-heading text-base font-semibold">
            Suggestions
          </h3>
          {actionableAi.length > 1 && tab === "active" ? (
            <Button variant="outline" size="sm" onClick={() => onDraft(actionableAi.map((c) => c.suggestion))}>
              <SparklesIcon data-icon="inline-start" aria-hidden />
              Fix all with AI ({actionableAi.length})
            </Button>
          ) : null}
        </div>

        <div role="tablist" aria-label="Suggestions" className="flex gap-1 rounded-lg bg-muted p-1">
          {(["active", "fixed"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              id={`suggestions-tab-${t}`}
              aria-selected={tab === t}
              aria-controls="suggestions-panel"
              tabIndex={tab === t ? 0 : -1}
              onClick={() => setTab(t)}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  const next = t === "active" ? "fixed" : "active";
                  setTab(next);
                  document.getElementById(`suggestions-tab-${next}`)?.focus();
                }
              }}
              className={cn(
                "min-h-11 flex-1 cursor-pointer rounded-md px-3 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                tab === t ? "bg-card shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t === "active" ? "Active" : "Fixed"} ({t === "active" ? cards.active.length : cards.fixed.length})
            </button>
          ))}
        </div>

        <div id="suggestions-panel" role="tabpanel" aria-labelledby={`suggestions-tab-${tab}`} className="flex flex-col gap-3">
          {list.length === 0 ? (
            <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
              {tab === "active"
                ? analysis
                  ? "Nothing left to fix. Nice work."
                  : "No tips right now. Get AI feedback for suggestions on your wording."
                : "Fixed suggestions show up here."}
            </p>
          ) : (
            list.map((card) =>
              card.kind === "rule" ? (
                <SuggestionCard
                  key={card.key}
                  id={card.key}
                  location={locationLabel(doc, card.tip.target)}
                  priority={card.priority}
                  status={card.status}
                  whatToImprove={<p>{card.tip.message}</p>}
                  why={ATS_RULE_HELP[card.tip.rule]}
                  actions={{ kind: "rule", onFix: () => goTo(card.tip.target) }}
                  onShowInPreview={() => onShowInPreview(card.tip.target)}
                  onHighlight={(el) => onHighlight(el ? card.tip.target : null, el)}
                />
              ) : (
                <div key={card.key} className={cn(card.declined && "opacity-60")}>
                  <SuggestionCard
                    id={card.suggestion.id}
                    location={locationLabel(doc, card.suggestion.target)}
                    priority={card.priority}
                    points={card.points}
                    status={card.status}
                    whatToImprove={
                      <ProposalDiff op={card.suggestion.op} before={card.suggestion.before ?? ""} after={card.suggestion.after ?? ""} />
                    }
                    why={card.suggestion.reason}
                    blockedReason={blockedReason(card.suggestion)}
                    tour={card.key === firstAiKey}
                    editRequest={editRequest?.id === card.suggestion.id ? editRequest.n : undefined}
                    actions={{
                      kind: "ai",
                      op: card.suggestion.op,
                      before: card.suggestion.before,
                      after: card.suggestion.after,
                      onFixWithAi: (text) => fixWithAi(card.suggestion, text),
                      onAccept: (text) => accept(card.suggestion, text),
                      onDecline: () => decline(card.suggestion),
                    }}
                    onShowInPreview={() => onShowInPreview(card.suggestion.target)}
                    onHighlight={(el) => onHighlight(el ? card.suggestion.target : null, el)}
                  />
                </div>
              ),
            )
          )}
          {declined.size > 0 && tab === "active" ? (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowDeclined((v) => !v)}>
              {showDeclined ? "Hide declined" : `Show declined (${declined.size})`}
            </Button>
          ) : null}
        </div>
      </section>

      <AnalyzingDialog run={run} canCancel={canCancel} onCancel={cancelRun} onRetry={start} onClose={dismissError} />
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
