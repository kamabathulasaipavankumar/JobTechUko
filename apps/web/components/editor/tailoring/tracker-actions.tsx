"use client";

import { jobRole, trackerToday, type TailorJob } from "@jobtechuko/shared";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { AppDialog, AppDialogHeader, AppDialogBody, AppDialogFooter, DialogTitle, DialogDescription,
  AlertDialogTitle, AlertDialogDescription } from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { appliedStatus } from "@/lib/job-tracker";
import type { TailoringContext } from "@/lib/tailoring/context";

type Tracker = NonNullable<Extract<TailoringContext, { kind: "copy" }>["tracker"]>;

export function TrackerActions({ tracker, job, copy }: {
  tracker: Tracker; job?: TailorJob; copy: string;
}) {
  const { linked, pending } = tracker;
  const router = useRouter();
  const [modal, setModal] = useState<"apply" | "replace" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(false);
  const [date, setDate] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const close = () => { setModal(null); setError(""); setReload(false); };

  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { markApplied, linkJob } = await import("@/app/(app)/jobs/actions");
      const result = pending
        ? await linkJob({ id: pending.id, revision: pending.revision }, copy, modal === "replace")
        : await markApplied(copy, linked && { id: linked.id, revision: linked.revision }, date, { company, role });
      if (!result.ok) {
        setError(result.error);
        setReload(result.reload);
        return;
      }
      setMessage(pending ? "Copy linked." : "Application saved.");
      close();
      router.refresh();
    } catch {
      setError("Couldn’t update Jobs. Your copy is safe. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  const problem = error && <div role="alert">{error} {reload && <Button variant="outline" onClick={() => window.location.reload()}>Reload</Button>}</div>;
  const preserve = linked && appliedStatus(linked.status) !== "applied";
  return <section aria-label="Job tracker" className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm">
    {tracker.unavailable ? <p>Couldn’t load Jobs. Reload to try again.</p> : pending ? <>
      <p className="w-full [overflow-wrap:anywhere]">Your copy is saved. {pending.role} at {pending.company} {pending.copy_id ? "already has a linked copy." : "isn’t linked yet."}</p>
      <Button disabled={busy} onClick={() => pending.copy_id ? setModal("replace") : void submit()}>
        {pending.copy_id ? "Replace linked copy" : "Retry link"}
      </Button>
      <Link href={`/resume/${copy}?view=tailoring`} className="inline-flex min-h-11 items-center underline">Keep unlinked</Link>
    </> : <>
      {linked && <span className="capitalize">{linked.status}</span>}
      {(linked || job) && <Button disabled={busy} variant="outline" onClick={() => {
        setDate(linked?.applied_on ?? trackerToday());
        setModal("apply");
      }}>{linked?.status === "applied" || (preserve && linked?.applied_on) ? "Edit applied date" : "Mark as applied"}</Button>}
    </>}
    <Link href="/jobs" className="inline-flex min-h-11 items-center font-medium text-primary underline">View jobs</Link>
    <span role="status">{message}</span>
    {!modal && problem}
    {modal === "replace" && <AppDialog open alert size="sm" onOpenChange={close} busy={busy}>
      <AppDialogHeader><AlertDialogTitle>Replace linked copy?</AlertDialogTitle></AppDialogHeader>
      <AppDialogBody><AlertDialogDescription>This links the new copy to the job. Both resumes and their drafts stay saved.</AlertDialogDescription>{problem}</AppDialogBody>
      <AppDialogFooter><Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button disabled={busy} onClick={() => void submit()}>Replace link</Button></AppDialogFooter>
    </AppDialog>}
    {modal === "apply" && <AppDialog open onOpenChange={close} busy={busy}>
      <AppDialogHeader><DialogTitle>Record application</DialogTitle>
        <DialogDescription>{!linked ? "This creates a tracker entry linked to this copy." : preserve ? "Your current stage will be kept." : "Update this job in your tracker."} Nothing is sent to the employer.</DialogDescription>
      </AppDialogHeader>
      <AppDialogBody>
        <form id="record-application" className="grid gap-4" onSubmit={e => { e.preventDefault(); void submit(); }}>
          {!linked && job && <>
            {jobRole(job) ? <strong>{jobRole(job)}</strong> : <label>Role<Input required maxLength={200} value={role} onChange={e => setRole(e.target.value)} /></label>}
            {job.company?.trim() ? <p>{job.company}</p> : <label>Company<Input required maxLength={150} value={company} onChange={e => setCompany(e.target.value)} /></label>}
          </>}
          <label>Applied date<Input required type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        </form>
        {problem}
      </AppDialogBody>
      <AppDialogFooter><Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="submit" form="record-application" disabled={busy}>Save application</Button></AppDialogFooter>
    </AppDialog>}
  </section>;
}
