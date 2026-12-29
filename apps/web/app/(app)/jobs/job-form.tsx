"use client";

import { useState, type FormEvent } from "react";
import { postingSource, postingUrl, trackerMode, trackerSource, trackerStatus, type TrackerSource } from "@jobtechuko/shared";
import { AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogDescription, DialogTitle } from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { SharedJob } from "@/lib/job-share";
import { cancelJobShare, createJob, updateJob } from "./actions";
import { control, keyOf, label, type Job, type Row } from "./model";

const sources: Record<TrackerSource, string> = {
  linkedin: "LinkedIn", naukri: "Naukri", indeed: "Indeed", hiringcafe: "HiringCafe", company: "Company site", other: "Other",
};

type Props = {
  shared?: SharedJob;
  job: Job | null;
  id: string;
  rows: Row[];
  close: () => void;
  saved: (row: Job) => void;
};

export function JobForm({ shared, job, id, rows, close, saved }: Props) {
  const [url, setUrl] = useState(job?.url ?? shared?.url ?? "");
  const [source, setSource] = useState(job?.source ?? postingSource(url));
  const [manual, setManual] = useState(!!job && job.source !== postingSource(url));
  const [status, setStatus] = useState(job?.status ?? "saved");
  const [applied, setApplied] = useState(job?.applied_on ?? "");
  const [description, setDescription] = useState(job?.description ?? "");
  const [notes, setNotes] = useState(job?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const posting = postingUrl(url.trim());
  const clearing = !!job?.applied_on && !applied && status !== "applied";

  async function cancel() {
    if (busy) return;
    if (!shared) return close();
    setBusy(true);
    try {
      const result = await cancelJobShare(shared.id);
      if (result.ok) close();
      else setError(result.error);
    } catch {
      setError("Couldn’t clear this share. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const { confirmClear, ...input } = Object.fromEntries(fields);
    if (!job && !duplicate && rows.some(row =>
      (posting && posting.href === postingUrl(row.url ?? "")?.href) ||
      (["company", "role", "location"] as const).every(k =>
        (row[k] ?? "").toLowerCase() === String(input[k]).trim().toLowerCase()))) {
      setDuplicate(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = job ? await updateJob(keyOf(job), input, confirmClear === "on") : await createJob(id, input, shared?.id);
      if (result.ok) saved(result.row);
      else {
        setError(result.error);
        setReload(result.reload);
      }
    } catch {
      setError("Couldn’t save. Your changes are still here. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <AppDialog focusField open onOpenChange={open => { if (!open) void cancel(); }} size="lg" busy={busy}>
    <AppDialogHeader>
      <DialogTitle>{job ? "Edit job" : "Add job"}</DialogTitle>
      <DialogDescription>{shared ? <span className="break-all">Shared from {new URL(shared.url).host}</span> : "Role and company are required. Everything else is optional."}</DialogDescription>
    </AppDialogHeader>
    <AppDialogBody>
      <form id="job-fields" onSubmit={submit} onChange={() => setDuplicate(false)}>
        <fieldset disabled={busy} className="grid min-w-0 gap-4 text-sm font-medium [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Role<Input name="role" defaultValue={job?.role ?? shared?.role} required pattern=".*\S.*" maxLength={200} /></label>
            <label>Company<Input name="company" defaultValue={job?.company} required pattern=".*\S.*" maxLength={150} /></label>
          </div>
          <label>Posting link<Input name="url" type="url" placeholder="https://" maxLength={2048} value={url}
            onChange={e => {
              setUrl(e.target.value);
              if (!manual) setSource(postingSource(e.target.value));
            }} /></label>
          {!job && <p className="text-xs text-muted-foreground">On iPhone, copy the job link and paste it here.</p>}
          {url.trim() && !posting && <p className="text-destructive">Use a public HTTP or HTTPS link without login details.</p>}
          {posting?.protocol === "http:" && <p role="status">This link uses HTTP. The connection is not secure.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Source<select className={control} name="source" value={source}
              onChange={e => { setSource(e.target.value); setManual(true); }}>
              {trackerSource.options.map(s => <option key={s} value={s}>{sources[s]}</option>)}
            </select></label>
            <label>Location<Input name="location" defaultValue={job?.location ?? ""} maxLength={150} /></label>
            <label>Work mode<select className={control} name="work_mode" defaultValue={job?.work_mode ?? ""}>
              <option value="">Unspecified</option>
              {trackerMode.options.map(s => <option key={s} value={s}>{label(s)}</option>)}
            </select></label>
            <label>Status<select className={control} name="status" value={status} onChange={e => setStatus(e.target.value)}>
              {trackerStatus.options.map(s => <option key={s} value={s}>{label(s)}</option>)}
            </select></label>
            <label>Applied date<Input name="applied_on" type="date" value={applied} onChange={e => setApplied(e.target.value)}
              required={!!job?.applied_on && status === "applied"} /></label>
            <label>Follow-up date<Input name="follow_up_on" type="date" defaultValue={job?.follow_up_on ?? ""} /></label>
          </div>
          {status === "applied" && !applied && <p>{job?.applied_on ? "Applied jobs need a date." : "Leave blank to use today’s date in India."}</p>}
          {clearing && <label className="min-h-11 grid-cols-[auto_1fr] items-center">
            <input type="checkbox" name="confirmClear" required />Confirm clearing the applied date
          </label>}
          <label>Job description<Textarea name="description" rows={4} value={description} aria-describedby="jd-info"
            onChange={e => setDescription(e.target.value)} /></label>
          <p id="jd-info" className="text-xs text-muted-foreground">Tailoring needs at least 300 characters. {description.length.toLocaleString("en-IN")} / 15,000</p>
          <label>Private notes<Textarea name="notes" value={notes} aria-describedby="notes-info" onChange={e => setNotes(e.target.value)} /></label>
          <p id="notes-info" className="text-xs text-muted-foreground">{notes.length.toLocaleString("en-IN")} / 4,000</p>
        </fieldset>
      </form>
    </AppDialogBody>
    <AppDialogFooter className="flex-wrap">
      {duplicate && <p role="alert" className="w-full">A similar job is already saved. Save separately for a new application.</p>}
      {error && <p role="alert" className="w-full text-destructive">{error}</p>}
      {description.length > 15000 || notes.length > 4000 ? <p role="alert">Shorten the description or notes to fit the limit.</p> : null}
      <Button variant="outline" disabled={busy} onClick={cancel}>Cancel</Button>
      {reload ? <Button onClick={() => window.location.reload()}>Reload</Button> :
        <Button type="submit" form="job-fields" disabled={busy || (!!url.trim() && !posting) || description.length > 15000 || notes.length > 4000}>
          {busy ? "Saving…" : job ? "Save changes" : duplicate ? "Save separately" : "Save job"}
        </Button>}
    </AppDialogFooter>
  </AppDialog>;
}
