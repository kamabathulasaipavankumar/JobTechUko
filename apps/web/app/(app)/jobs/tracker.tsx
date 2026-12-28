"use client";

import type { SharedJob } from "@/lib/job-share";
import { useHydrated } from "@/lib/use-hydrated";
import { useRef, useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, CalendarClock, Ellipsis, History, Plus, Search } from "lucide-react";
import { postingUrl, trackerStatus, type Tables } from "@jobtechuko/shared";
import { AppDialog, AppDialogBody, AppDialogHeader, AppDialogFooter, AlertDialogTitle, AlertDialogDescription,
  DialogTitle, DialogDescription } from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { changeJobStatus, deleteJob, jobHistory, readJob } from "./actions";
import { CopyLink, TailorDialog } from "./tailor-dialog";
import type { Base } from "./model";
import { JobForm } from "./job-form";
import { control, dateLabel, keyOf, label, visibleJobs, type Filter, type Job, type Row } from "./model";

type Dialog = { type: "tailor"; job: Job } | { type: "form"; job: Job | null; id: string; shared?: SharedJob } | { type: "delete"; row: Row } |
  { type: "history"; row: Row; events: Tables<"tracked_job_events">[]; more: boolean };

export function Tracker({ initial, today, bases = [], shared }: { shared?: SharedJob; initial: Row[]; today: string; bases?: Base[] }) {
  const hydrated = useHydrated();
  const [jobs, setJobs] = useState(initial);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<Dialog | null>(shared ? { type: "form", job: null, id: shared.id, shared } : null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ error: string; reload: boolean } | null>(null);
  const [message, setMessage] = useState("");
  const add = useRef<HTMLButtonElement>(null);
  const { rows, counts } = visibleJobs(jobs, search, filter);

  function open(next: Dialog | null) {
    setFailure(null);
    setDialog(next);
  }
  function start() {
    open({ type: "form", job: null, id: crypto.randomUUID() });
  }
  function save(row: Job) {
    setJobs(prev => [{ ...row, copy: prev.find(r => r.id === row.id)?.copy }, ...prev.filter(r => r.id !== row.id)]);
    if (dialog?.type === "form" && !dialog.job) {
      setSearch("");
      setFilter("all");
    }
    setMessage("Job saved.");
    open(null);
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setMessage("");
    try {
      await task();
    } catch {
      setFailure({ error: "Couldn’t complete this request. Please try again.", reload: false });
    } finally {
      setBusy(false);
    }
  }
  function history(row: Row) {
    const previous = dialog?.type === "history" ? dialog.events : [];
    return run(async () => {
      const result = await jobHistory(row.id, previous.at(-1)?.revision);
      if (!result.ok) return setFailure(result);
      open({ type: "history", row, events: [...previous, ...result.events], more: result.more });
    });
  }
  const problem = failure && <div role="alert" className="text-sm text-destructive">{failure.error}{" "}
    {failure.reload && <Button variant="outline" onClick={() => window.location.reload()}>Reload</Button>}
  </div>;

  return <div className="mx-auto max-w-5xl space-y-6">
    <header className="flex items-center justify-between gap-3">
      <div><h1 className="font-heading text-3xl font-bold tracking-tight">Jobs</h1>
        <p className="mt-1 text-sm text-muted-foreground">Track applications and follow-ups in one place.</p>
      </div>
      <Button ref={add} className="min-h-11" onClick={start} disabled={!hydrated || busy}><Plus />Add job</Button>
    </header>
    <span role="status" className="sr-only">{message}</span>
    {!dialog && problem}
    {jobs.length > 0 && <div className="space-y-3">
      <div className="relative">
        <Search aria-hidden className="absolute top-3 left-3 size-5 text-muted-foreground" />
        <Input className="min-h-11 pl-10" type="search" aria-label="Search jobs" placeholder="Search company, role or location"
          value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1">
        {(["all", ...trackerStatus.options] as const).map(s =>
          <Button key={s} variant={filter === s ? "secondary" : "ghost"} aria-pressed={filter === s} onClick={() => setFilter(s)}
            className="min-h-11 gap-2 rounded-full px-3 aria-pressed:bg-primary aria-pressed:text-primary-foreground">
            {label(s)} <span className="tabular-nums opacity-90">{counts[s]}</span>
          </Button>)}
      </div>
    </div>}
    {!rows.length ? <section className="rounded-2xl border bg-card px-5 py-14 text-center">
      <BriefcaseBusiness aria-hidden className="mx-auto mb-4 size-12 rounded-xl bg-muted p-3 text-primary" />
      <h2 className="text-xl font-semibold">{jobs.length ? "No results" : "No saved jobs yet"}</h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">{jobs.length ? "Try a different search or clear your filters." :
        "Add a role and company to get started. You can save a campus opening even without a link."}</p>
      {jobs.length > 0 && <Button className="mt-4" variant="outline" onClick={() => { setSearch(""); setFilter("all"); }}>Clear filters</Button>}
    </section> : <ul className="divide-y rounded-2xl border bg-card shadow-xs">
      {rows.map(row => {
        const url = row.url && postingUrl(row.url);
        const overdue = row.follow_up_on && row.follow_up_on < today;
        return <li key={row.id} className="grid min-w-0 gap-x-6 gap-y-2 p-4 [overflow-wrap:anywhere] sm:grid-cols-[1fr_auto] sm:p-5">
          <div className="min-w-0">
            <h2 className="text-lg leading-snug font-semibold">{row.role}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{[row.company, row.location, row.work_mode && label(row.work_mode)].filter(Boolean).join(" · ")}</p>
            <CopyLink row={row} />
          </div>
          <div className="flex items-center gap-2">
            <select aria-label={`Status for ${row.role} at ${row.company}`} className={control + " flex-1 font-medium"}
              value={row.status} disabled={!hydrated} aria-disabled={busy}
              onChange={e => {
                const status = e.target.value;
                void run(async () => {
                  const result = await changeJobStatus(keyOf(row), status);
                  if (!result.ok) return setFailure(result);
                  save(result.row);
                });
              }}>
              {trackerStatus.options.map(s => <option key={s} value={s}>{label(s)}</option>)}
            </select>
            <DropdownMenu>
              <DropdownMenuTrigger disabled={!hydrated || busy} render={<Button variant="ghost" className="size-11 min-h-11 min-w-11 p-0" aria-label={`More for ${row.role}`} />}><Ellipsis /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem className="min-h-11" onClick={() => void run(async () => {
                  const result = await readJob(keyOf(row));
                  if (!result.ok) return setFailure(result);
                  open({ type: "form", job: result.row, id: row.id });
                })}>Edit</DropdownMenuItem>
                <DropdownMenuItem className="min-h-11 text-destructive" onClick={() => open({ type: "delete", row })}>Delete</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {row.applied_on && <span>Applied {dateLabel(row.applied_on)}</span>}
            {row.follow_up_on && <span className={overdue ? "rounded-md bg-amber-100 px-2 py-1 text-amber-950" : ""}>
              <CalendarClock className="mr-1 inline size-4" />{overdue ? "Overdue" : "Follow up"} · {dateLabel(row.follow_up_on)}
            </span>}
            <Button variant="outline" className="min-h-11" disabled={!hydrated || busy} onClick={() => void run(async () => {
              const result = await readJob(keyOf(row));
              if (!result.ok) return setFailure(result);
              open({ type: "tailor", job: result.row });
            })}>Tailor to this job</Button>
            {url && <a className="inline-flex min-h-11 min-w-0 items-center gap-1 font-medium text-primary hover:underline"
              href={url.href} target="_blank" rel="noopener noreferrer">
              <span>Open posting · {url.hostname}{url.protocol === "http:" && " (HTTP · not secure)"}</span><ArrowUpRight className="size-4 shrink-0" />
            </a>}
          </div>
          <Button variant="ghost" className="min-h-11 justify-self-start text-muted-foreground sm:justify-self-end"
            disabled={!hydrated || busy} onClick={() => void history(row)}><History />Status history</Button>
        </li>;
      })}
    </ul>}
    {dialog?.type === "tailor" && <TailorDialog job={dialog.job} bases={bases} close={() => open(null)} />}
    {dialog?.type === "form" && <JobForm shared={dialog.shared} job={dialog.job} id={dialog.id} rows={jobs} close={() => open(null)} saved={save} />}
    {dialog?.type === "delete" && <AppDialog open alert size="sm" busy={busy} onOpenChange={() => open(null)} finalFocus={add}>
      <AppDialogHeader><AlertDialogTitle>Delete job?</AlertDialogTitle></AppDialogHeader>
      <AppDialogBody>
        <AlertDialogDescription>This removes the tracker entry for {dialog.row.role} at {dialog.row.company}, including its notes and history. Resumes are never deleted.</AlertDialogDescription>
        {problem}
      </AppDialogBody>
      <AppDialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => open(null)}>Cancel</Button>
        <Button variant="destructive" disabled={busy} onClick={() => void run(async () => {
          const result = await deleteJob(keyOf(dialog.row));
          if (!result.ok) return setFailure(result);
          setJobs(prev => prev.filter(r => r.id !== dialog.row.id));
          setMessage("Job deleted.");
          open(null);
        })}>Delete job</Button>
      </AppDialogFooter>
    </AppDialog>}
    {dialog?.type === "history" && <AppDialog open busy={busy} onOpenChange={() => open(null)}>
      <AppDialogHeader><DialogTitle>Status history</DialogTitle>
        <DialogDescription>{dialog.row.role} · {dialog.row.company}</DialogDescription>
      </AppDialogHeader>
      <AppDialogBody>
        <ol className="ml-2 border-l pl-5">
          {dialog.events.map(event => <li key={event.revision} className="relative pb-5">
            <span className="absolute top-1 -left-[25px] size-2 rounded-full bg-primary" />
            <strong>{label(event.status)}</strong>
            <time className="block text-muted-foreground" dateTime={event.changed_at}>{dateLabel(event.changed_at, true)} IST</time>
          </li>)}
        </ol>
        {problem}
        {dialog.more && <Button variant="outline" disabled={busy} onClick={() => void history(dialog.row)}>Older changes</Button>}
      </AppDialogBody>
    </AppDialog>}
  </div>;
}
