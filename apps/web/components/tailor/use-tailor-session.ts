"use client";

import {
  type ProposalsDebug,
  type AcceptedChange,
  applyUserSkills,
  buildTailored,
  type JobExtraction,
  jobRole,
  matchGains,
  matchJob,
  isJobSkill,
  parseMatchEvent,
  parseProposalsEvent,
  type Resume,
  type TailorJob,
  type UserSkill,
} from "@jobtechuko/shared";
import { trackedHref, type Prefill } from "@/lib/job-tracker";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { createTailoredResume } from "@/app/(app)/resume/[id]/tailor/actions";
import { showTailoredSaved } from "./tailored-saved-toast";
import { clearSession, emptySession, parseSession, readSessionRaw, sessionKey, writeSession, type TailorSession } from "./tailor-session";
import { useTailorRequest } from "./use-tailor-request";

/**
 * A job opened from elsewhere (`?job=`: Re-tailor, View job): its match is shown without an AI call.
 * `userAdded`: the skills the student added ("I know this") on the newest copy for this job.
 */
export type InitialJob = { job: TailorJob; extraction: JobExtraction; description: string; userAdded?: UserSkill[] };

const noSubscribe = () => () => {};
const SAVE_FAILED = "Couldn't save your latest changes first. Check your connection and try again.";

/**
 * The tailoring of one base resume, as the editor's Tailoring mode runs it:
 * the job, its match, the proposals and what the student accepted. Kept in
 * sessionStorage (this tab), so a reload keeps a match and the proposals a
 * tailoring already paid for. `base` is the editor's live document; the
 * routes read the SAVED row, so every request saves the newest changes first
 * (`flushAndWait`). Nothing here writes the base (B8): Save creates a new row.
 */
export function useTailorSession({
  userId,
  resumeId,
  base,
  initialJob, tracked: initialTarget,
  flushAndWait,
}: {
  userId: string;
  resumeId: string;
  base: Resume;
  initialJob: InitialJob | null;
  tracked?: Prefill;
  flushAndWait: () => Promise<boolean>;
}) {
  const router = useRouter();
  // Refreshing the allowance must not replace the revision we started from.
  const [tracked] = useState(initialTarget);
  // Keep tracker sessions in memory, separate from the base resume's stored session.
  const key = tracked ? null : sessionKey(userId, resumeId);
  const raw = useSyncExternalStore(
    noSubscribe,
    () => key ? readSessionRaw(key) : null,
    () => null,
  );
  const restored = useMemo(() => parseSession(raw), [raw]);
  const seed = useMemo<TailorSession>(() => {
    if (tracked && !restored) return emptySession({ description: tracked.description, title: tracked.role, company: tracked.company });
    if (initialJob && restored?.match?.job.id !== initialJob.job.id) {
      return {
        ...emptySession({ description: initialJob.description, title: jobRole(initialJob.job) ?? "", company: initialJob.job.company ?? "" }),
        match: { job: initialJob.job, extraction: initialJob.extraction, reused: true },
        userSkills: initialJob.userAdded?.filter((s) => isJobSkill(initialJob.extraction, s)) ?? [],
      };
    }
    const extraction = restored?.match?.extraction;
    return restored && extraction
      ? { ...restored, userSkills: restored.userSkills.filter((s) => isJobSkill(extraction, s)) }
      : restored ?? emptySession();
  }, [initialJob, restored, tracked]);
  // undefined: nothing changed in this visit yet, so the restored (or seeded) session is the state.
  const [current, setCurrent] = useState<TailorSession | undefined>(undefined);
  const session = current ?? seed;

  const update = useCallback(
    (change: (s: TailorSession) => TailorSession) => {
      setCurrent((previous) => {
        const next = change(previous ?? seed);
        if (key) writeSession(key, next);
        return next;
      });
    },
    [key, seed],
  );

  const matchReq = useTailorRequest(parseMatchEvent);
  const proposalsReq = useTailorRequest(parseProposalsEvent);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Dev server only: what the filter removed from the last tailoring and why (kept in memory, never stored). */
  const [debug, setDebug] = useState<ProposalsDebug | null>(null);
  const savedRef = useRef(false);

  const { match, proposals } = session;
  const extraction = match?.extraction ?? null;
  const ownProposals = match && proposals?.jobId === match.job.id ? proposals : null;
  const baseMatch = useMemo(() => (extraction ? matchJob(base, extraction) : null), [base, extraction]);
  /** The base plus the student's own skills ("I know this"): where the tailored copy starts. */
  const withUser = useMemo(() => applyUserSkills(base, session.userSkills), [base, session.userSkills]);
  const start = withUser.resume;
  const built = useMemo(
    () =>
      ownProposals || session.userSkills.length > 0 ? buildTailored(start, ownProposals?.suggestions ?? [], session.accepted) : null,
    [start, ownProposals, session.accepted, session.userSkills.length],
  );
  const tailoredMatch = useMemo(() => (built && extraction ? matchJob(built.resume, extraction) : null), [built, extraction]);
  const gains = useMemo(() => (baseMatch && tailoredMatch ? matchGains(baseMatch, tailoredMatch) : []), [baseMatch, tailoredMatch]);
  /** Accepted changes that apply, plus the student's own skills that do. */
  const applied = (built?.applied.length ?? 0) + withUser.applied.length;

  // Accepted (or added) but not saved: the browser asks before closing the tab.
  const dirty = (session.accepted.length > 0 || session.userSkills.length > 0 || (tracked && !!ownProposals)) && !saving;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (savedRef.current) return;
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setInput = useCallback(
    (input: Partial<TailorSession["input"]>) => update((prev) => ({ ...prev, input: { ...prev.input, ...input } })),
    [update],
  );

  /** "Check my match": free (no monthly quota). Returns true when a match is shown. */
  const check = useCallback(async () => {
    proposalsReq.reset();
    if (!(await flushAndWait())) {
      toast.error(SAVE_FAILED);
      return false;
    }
    const { description, title, company } = session.input;
    const done = await matchReq.start("/api/tailor/match", {
      resumeId,
      description,
      title: title.trim() || undefined,
      company: company.trim() || undefined,
    });
    if (!done) return false;
    update((prev) => {
      const same = prev.proposals?.jobId === done.job.id;
      return {
        ...prev,
        match: { job: done.job, extraction: done.extraction, reused: done.reused },
        userSkills: prev.userSkills.filter((s) => isJobSkill(done.extraction, s)),
        proposals: same ? prev.proposals : null,
        accepted: same ? prev.accepted : [],
        declined: same ? prev.declined : [],
      };
    });
    return true;
  }, [flushAndWait, matchReq, proposalsReq, resumeId, session.input, update]);

  /** "Tailor my resume": 1 tailoring (the route meters it). Returns true when proposals are shown. */
  const tailor = useCallback(async () => {
    if (!match) return false;
    if (ownProposals) return true;
    if (!(await flushAndWait())) {
      toast.error(SAVE_FAILED);
      return false;
    }
    // The student's own skills count as resume text for this tailoring (the server re-validates them).
    const done = await proposalsReq.start("/api/tailor/proposals", { resumeId, jobId: match.job.id, userSkills: session.userSkills });
    if (!done) return false;
    setDebug(done.debug ?? null);
    update((prev) => ({
      ...prev,
      proposals: { usageId: done.usageId, jobId: match.job.id, suggestions: done.suggestions, dropped: done.dropped },
      accepted: [],
      declined: [],
    }));
    router.refresh(); // the header's usage pill and "N left"
    return true;
  }, [flushAndWait, match, ownProposals, proposalsReq, resumeId, router, session.userSkills, update]);

  const accept = useCallback(
    (change: AcceptedChange) =>
      update((prev) => ({
        ...prev,
        accepted: [...prev.accepted.filter((c) => c.id !== change.id), change],
        declined: prev.declined.filter((id) => id !== change.id),
      })),
    [update],
  );
  const undo = useCallback((id: string) => update((prev) => ({ ...prev, accepted: prev.accepted.filter((c) => c.id !== id) })), [update]);
  const decline = useCallback(
    (id: string) =>
      update((prev) => ({
        ...prev,
        accepted: prev.accepted.filter((c) => c.id !== id),
        declined: prev.declined.includes(id) ? prev.declined : [...prev.declined, id],
      })),
    [update],
  );
  /** "I know this": adds the student's skill to the tailored copy (replacing an earlier one for the same term). */
  const addUserSkill = useCallback(
    (skill: UserSkill) =>
      update((prev) => ({
        ...prev,
        userSkills: [...prev.userSkills.filter((u) => u.term.toLowerCase() !== skill.term.toLowerCase()), skill].slice(-20),
      })),
    [update],
  );
  const removeUserSkill = useCallback(
    (id: string) => update((prev) => ({ ...prev, userSkills: prev.userSkills.filter((u) => u.id !== id) })),
    [update],
  );
  const restore = useCallback((id: string) => update((prev) => ({ ...prev, declined: prev.declined.filter((d) => d !== id) })), [update]);

  /** Creates the tailored copy as a NEW resume, then opens it. The base is saved first, never changed. */
  const save = useCallback(async () => {
    if (!match || !built) return;
    setSaving(true);
    setSaveError(null);
    if (!(await flushAndWait())) {
      setSaveError(SAVE_FAILED);
      setSaving(false);
      return;
    }
    const userAdded = session.userSkills.filter((u) => withUser.applied.includes(u.id));
    const result = await createTailoredResume({ usageId: ownProposals?.usageId, baseId: resumeId, jobId: match.job.id, data: built.resume, userAdded });
    if (!result.ok) {
      setSaveError(result.error);
      setSaving(false);
      return;
    }
    savedRef.current = true;
    if (key) clearSession(key);
    const copyId = result.id;
    if (tracked) {
      // The copy is durable. A stale revision or failed link must never repeat the save or the AI call.
      let linked = false;
      if (!tracked.copy_id) {
        try {
          const { linkJob } = await import("@/app/(app)/jobs/actions");
          linked = (await linkJob({ id: tracked.id, revision: tracked.revision }, copyId)).ok;
        } catch {
          // The destination re-reads the link before offering Retry.
        }
      }
      if (linked) {
        showTailoredSaved(copyId, (href) => router.push(href));
      }
      router.push(trackedHref(copyId, tracked.id));
      return;
    }
    showTailoredSaved(copyId, (href) => router.push(href));
    router.push(`/resume/${copyId}`);
  }, [built, flushAndWait, key, match, ownProposals, resumeId, router, session.userSkills, tracked, withUser.applied]);

  return {
    session,
    match,
    ownProposals,
    baseMatch,
    start,
    skippedUserSkills: withUser.skipped,
    built,
    tailoredMatch,
    gains,
    applied,
    dirty,
    matchReq,
    proposalsReq,
    saving,
    saveError,
    debug,
    setInput,
    check,
    tailor,
    accept,
    undo,
    decline,
    restore,
    addUserSkill,
    removeUserSkill,
    save,
  };
}

export type TailorSessionApi = ReturnType<typeof useTailorSession>;
