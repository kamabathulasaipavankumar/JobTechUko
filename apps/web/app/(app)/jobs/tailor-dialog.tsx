"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogDescription, DialogTitle } from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fullDescription, trackedHref } from "@/lib/job-tracker";

import { control, keyOf, type Base, type Job, type Row } from "./model";
import { prepareJob } from "./actions";

export function CopyLink({ row }: { row: Row }) {
  if (!row.copy_id || !row.copy) return <p className="text-sm text-muted-foreground">No resume linked</p>;
  return <div className="flex flex-wrap items-center gap-x-3 text-sm">
    <Link className="inline-flex min-h-11 min-w-0 items-center font-medium text-primary hover:underline"
      href={`/resume/${row.copy_id}?view=tailoring`}>{row.copy.title}</Link>
    {row.copy.email && <span>Email drafted</span>}
    {row.copy.letter && <span>Cover letter drafted</span>}
  </div>;
}

export function TailorDialog({ job, bases, close }: { job: Job; bases: Base[]; close: () => void }) {
  const router = useRouter();
  const [base, setBase] = useState(bases[0]?.id ?? "");
  const [text, setText] = useState(job.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(false);
  const valid = fullDescription(text);
  async function proceed(destination: "base" | "create" | "import") {
    setBusy(true);
    try {
      if (text !== job.description) {
        const result = await prepareJob(keyOf(job), text);
        if (!result.ok) {
          setError(result.error);
          setReload(result.reload);
          setBusy(false);
          return;
        }
      }
      if (destination === "create") {
        const { createResume } = await import("../dashboard/actions");
        const result = await createResume(job.id);
        if (result.ok && result.id) return router.push(trackedHref(result.id, job.id));
        if (!result.ok) setError(result.error ?? "Could not create resume.");
        setBusy(false);
      } else {
        router.push(destination === "import" ? `/resume/import?tracked=${job.id}` : trackedHref(base, job.id));
      }
    } catch {
      setBusy(false);
      setError("Could not continue. Reload and try again.");
      setReload(true);
    }
  }
  return <AppDialog focusField open size="lg" busy={busy} onOpenChange={close}>
    <AppDialogHeader><DialogTitle>Tailor to this job</DialogTitle>
      <DialogDescription>{job.role} · {job.company}</DialogDescription>
    </AppDialogHeader>
    <AppDialogBody>
      <label className="grid gap-2 font-medium">Full job description
        <Textarea className="max-h-44 min-h-32 font-normal" value={text} onChange={e => setText(e.target.value)} />
      </label>
      <p className="text-muted-foreground">{valid ? "Check that this is the full posting." : "Paste the full description, including requirements (300–15,000 characters)."} Changes are saved to this job when you continue.</p>
      {bases.length ? <label className="grid gap-2 font-medium">Base resume
        <select className={control + " w-full"} value={base} onChange={e => setBase(e.target.value)}>
          {bases.map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>
      </label> : <p>Create or import a base resume first. You’ll return to this job in Tailoring.</p>}
      <p className="text-muted-foreground">You choose when to check your match. Your base resume stays unchanged.</p>
      {error && <p role="alert">{error}</p>}
    </AppDialogBody>
    <AppDialogFooter>
      {reload ? <Button onClick={() => window.location.reload()}>Reload</Button> : bases.length ?
        <Button disabled={!valid || busy} onClick={() => void proceed("base")}>Continue to tailoring</Button> :
        <><Button variant="outline" disabled={!valid || busy} onClick={() => void proceed("import")}>Import resume</Button>
          <Button disabled={!valid || busy} onClick={() => void proceed("create")}>Create resume</Button></>}
    </AppDialogFooter>
  </AppDialog>;
}
