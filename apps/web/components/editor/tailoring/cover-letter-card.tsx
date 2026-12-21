"use client";

import { CoverLetterParagraphsSchema, CoverLetterEditSchema, draftIsOutdated, type CoverLetter, type CoverLetterResponse, type Resume } from "@jobtechuko/shared";
import { letterForResume } from "@jobtechuko/templates";
import { ChevronDownIcon, CopyIcon, DownloadIcon, EllipsisIcon, FileTextIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { deleteCoverLetter, readCoverLetter, saveCoverLetter } from "@/app/(app)/resume/[id]/cover-letter-actions";
import { requestConsent } from "@/components/consent/request-consent";
import { useAutosave } from "@/components/editor/use-autosave";
import { ErrorNote } from "@/components/tailor/tailor-action";
import {
  AlertDialogCancel, AlertDialogDescription, AlertDialogTitle, AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import type { EmailContext } from "@/lib/application-email/context";
import { DraftButtons } from "./draft-buttons";
import { aiCost, CANCELLED, FALLBACK, FALLBACK_TAIL, GENERIC, JOB_GONE, NETWORK, SAVED_ANYWAY, SOURCE_LABEL } from "./email-messages";
import { EmailProgress } from "./email-progress";

type Action = "template" | "ai" | "delete" | "download" | "word";
type Edit = Pick<CoverLetter, "createdAt" | "paragraphs">;

export function CoverLetterCard({ resumeId, doc, email, initial, resumeSavedAt, flushAndWait }: {
  resumeId: string;
  doc: Resume;
  email: EmailContext;
  initial: CoverLetter | null;
  resumeSavedAt: string | null;
  flushAndWait: () => Promise<boolean>;
}) {
  const ids = useId();
  const router = useRouter();
  const [expanded, setExpanded] = useState(true);
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState<Action | null>(null);
  const [confirm, setConfirm] = useState<Exclude<Action, "download" | "word"> | null>(null);
  const [progress, setProgress] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.location.hash === "#cover-letter") {
      heading.current?.focus({ preventScroll: true });
      heading.current?.closest("section")?.scrollIntoView({ block: "start" });
    }
  }, []);
  const opener = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController | null>(null);
  // A flush can finish in this same event, before React commits another render.
  const editedAt = useRef(initial?.editedAt ?? null);
  const autosave = useAutosave<Edit>(async ({ createdAt, paragraphs }) => {
    const result = await saveCoverLetter(resumeId, createdAt, { paragraphs });
    if (result.ok) editedAt.current = result.savedAt;
    return result;
  }, 1000);
  const status = autosave.status;
  const cost = aiCost(email.usage);
  const disabled = !!busy || !email.jobAvailable;
  const updated = resumeSavedAt && Date.parse(resumeSavedAt) > Date.parse(email.updatedAt) ? resumeSavedAt : email.updatedAt;
  const preview = draft && letterForResume(doc, draft, email.company, undefined, email.role);
  const fallback = draft?.source === "template" && draft.templateReason !== "chosen" ? draft.templateReason : null;
  const valid = !draft || CoverLetterEditSchema.safeParse({ paragraphs: draft.paragraphs }).success;
  const url = `/api/resume/${resumeId}/cover-letter`;

  function show(next: CoverLetter | null) {
    editedAt.current = next?.editedAt ?? null;
    setDraft(next);
    heading.current?.focus({ preventScroll: true });
  }

  function change(index: number, value: string) {
    if (!draft) return;
    setError(null);
    const paragraphs = draft.paragraphs.map((p, i) => i === index ? value : p);
    setDraft({ ...draft, paragraphs });
    if (CoverLetterEditSchema.safeParse({ paragraphs }).success) autosave.schedule({ createdAt: draft.createdAt, paragraphs });
  }

  async function copy() {
    if (!draft) return;
    try {
      const paragraphs = draft.paragraphs.map(p => p.trim());
      await navigator.clipboard.writeText(letterForResume(doc, { paragraphs }, email.company, undefined, email.role).text);
      toast.success("Cover letter copied.");
    } catch {
      setError("Couldn't copy the letter. Check clipboard permissions.");
    }
  }

  async function download(version: string, format: "pdf" | "docx") {
    const response = await fetch(url + "/" + format + "?version=" + encodeURIComponent(version));
    if (!response.ok) {
      const json = await response.json().catch(() => null);
      if (requestConsent(json?.reason)) return;
      return setError(json?.error ?? "Couldn't download the letter. Try again.");
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await response.blob());
    link.download = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "Cover_Letter." + format;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function run(action: Action) {
    if (controller.current) return;
    const abort = new AbortController();
    controller.current = abort;
    setExpanded(true);
    setBusy(action);
    setError(null);
    try {
      if (!valid || !(await autosave.flushAndWait())) {
        return setError("Save your edits before continuing. Fix the highlighted paragraph or retry saving.");
      }
      if (action === "delete") {
        if (!draft) return;
        const result = await deleteCoverLetter(resumeId, draft.createdAt);
        if (!result.ok) return setError(result.error);
        show(null);
        toast.success("Cover letter deleted.");
        return;
      }
      if (!(await flushAndWait())) return setError("Couldn't save your resume. Try again before continuing.");
      if (action === "download" || action === "word") {
        if (draft) await download(editedAt.current ?? draft.createdAt, action === "word" ? "docx" : "pdf");
        return;
      }
      if (action === "ai") setProgress(true);
      const response = await fetch(url, {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: abort.signal,
        body: JSON.stringify({ mode: action, previousCreatedAt: draft?.createdAt, previousEditedAt: editedAt.current }),
      });
      const json = await response.json() as CoverLetterResponse;
      if (!json.ok) {
        if (!requestConsent(json.code)) setError(json.error || GENERIC);
        return;
      }
      show(json.draft);
      if (action === "ai") router.refresh();
    } catch {
      if (!abort.signal.aborted) return setError(NETWORK);
      const result = await readCoverLetter(resumeId).catch(() => null);
      if (!result?.ok) return setError("Couldn't check the saved letter. Reload to see it.");
      if (result.draft && result.draft.createdAt !== draft?.createdAt) {
        show(result.draft);
        toast.info(result.draft.source === "ai" ? SAVED_ANYWAY : "A free template was saved.");
        router.refresh();
      } else toast(CANCELLED);
    } finally {
      controller.current = null;
      setBusy(null);
      setProgress(false);
      setCancelling(false);
    }
  }

  return (
    <section id="cover-letter" aria-labelledby={ids + "-title"} className="min-w-0 scroll-mt-4 rounded-xl border bg-card p-4 shadow-sm [overflow-wrap:anywhere] sm:p-5 [&_button]:min-h-11 [&_button]:min-w-11">
      <div className="flex items-center gap-2">
        <FileTextIcon aria-hidden className="size-5 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <h2 id={ids + "-title"} tabIndex={-1} ref={heading} className="font-heading text-lg font-bold outline-none">Cover letter</h2>
          <p className="text-sm text-muted-foreground">{[email.role, email.company].filter(Boolean).join(" · ")}</p>
        </div>
        {draft && <DropdownMenu>
          <DropdownMenuTrigger render={<Button ref={opener} variant="ghost" size="icon" disabled={!!busy} aria-label="More cover letter actions" />}>
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64 [&_[role=menuitem]]:min-h-11">
            <DropdownMenuItem disabled={disabled || cost.none} onClick={() => setConfirm("ai")}>
              <SparklesIcon /><span>Regenerate with AI<span className="block text-xs text-muted-foreground">{cost.text}</span></span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={disabled} onClick={() => setConfirm("template")}><FileTextIcon />Use free template</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setConfirm("delete")}><Trash2Icon />Delete letter</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>}
        <Button variant="ghost" size="icon" aria-expanded={expanded} aria-controls={ids}
          aria-label={expanded ? "Collapse cover letter" : "Expand cover letter"} onClick={() => setExpanded(!expanded)}>
          <ChevronDownIcon className={expanded ? "rotate-180" : ""} />
        </Button>
      </div>
      {draft && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="rounded-lg bg-muted px-2.5 py-1 font-medium">{SOURCE_LABEL[draft.source]}{draft.source === "ai" && draft.filled?.length ? " · some parts from the free template" : ""}</span>
        <span role="status" className="flex flex-wrap items-center gap-2">
          {!valid ? "Fix the highlighted paragraph to save." : status.kind === "error" ? <>
            {status.message}<Button variant="outline" size="sm" onClick={() => { setError(null); autosave.retry(); }}>Retry</Button>
          </> : status.kind === "pending" || status.kind === "saving" ? "Saving…" : "Saved"}
        </span>
      </div>}
      <div id={ids} hidden={!expanded} className="mt-3 flex min-w-0 flex-col gap-4 text-sm">
        {!email.jobAvailable && <p className="text-muted-foreground">{JOB_GONE}</p>}
        {draft && preview ? <>
          {fallback && <p role="note" className="text-muted-foreground">{FALLBACK[fallback]} {FALLBACK_TAIL}</p>}
          {draftIsOutdated(draft, updated) && <p role="note" className="rounded-lg bg-highlight p-3 text-highlight-foreground">Your resume changed after this letter was made. Check the details before using it.</p>}
          <div className="border-y py-4 leading-relaxed">
            <p className="text-base font-semibold">{preview.header.fullName}</p>
            <p className="whitespace-pre-wrap text-muted-foreground">{preview.header.contacts.join(" | ")}</p>
            <p className="mt-3">{preview.date}</p>
            {preview.recipient.map((line, i) => <p key={i}>{line}</p>)}
            <p className="mt-3 font-bold">{preview.subject}</p>
            <p className="mt-3">{preview.greeting}</p>
          </div>
          {draft.paragraphs.map((paragraph, i) => (
            <div key={i} className="flex min-w-0 flex-col gap-1.5">
              <label className="font-medium" htmlFor={ids + "-" + i}>Paragraph {i + 1}</label>
              <Textarea id={ids + "-" + i} className="min-h-20 max-h-72 min-w-0 leading-relaxed" rows={4}
                value={paragraph} readOnly={!!busy} aria-invalid={!CoverLetterParagraphsSchema.element.safeParse(paragraph).success}
                onChange={e => change(i, e.target.value)} />
              {!CoverLetterParagraphsSchema.element.safeParse(paragraph).success &&
                <p className="text-xs text-destructive">Enter one paragraph without line breaks.</p>}
            </div>
          ))}
          <p>{preview.signOff[0]}<br />{preview.signOff[1]}</p>
          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <h3 className="w-full font-semibold">Ready to use</h3>
            <Button disabled={!!busy} onClick={() => void run("download")}><DownloadIcon />{busy === "download" ? "Preparing PDF…" : "Download PDF"}</Button>
            <Button variant="outline" disabled={!!busy} onClick={() => void run("word")}><DownloadIcon />{busy === "word" ? "Preparing Word…" : "Download Word (.docx)"}</Button>
            <Button variant="outline" onClick={() => void copy()}><CopyIcon />Copy text</Button>
          </div>
        </> : <DraftButtons ids={ids} request={mode => void run(mode)} busy={busy} disabled={disabled} aiButton={opener} cost={cost} />}
        {error && <ErrorNote message={error} />}
      </div>
      <EmailProgress title="Drafting your cover letter" open={progress} cancelling={cancelling} opener={opener}
        onCancel={() => { setCancelling(true); controller.current?.abort(); }} />
      <AppDialog alert size="sm" open={!!confirm} onOpenChange={open => !open && setConfirm(null)} finalFocus={() => opener.current ?? true}>
        <AppDialogHeader><AlertDialogTitle>{confirm === "delete" ? "Delete this cover letter?" : "Replace this cover letter?"}</AlertDialogTitle></AppDialogHeader>
        <AppDialogBody><AlertDialogDescription>
          {confirm === "delete" ? "This deletes only the letter. Your resume, email and job stay saved." : "A new letter replaces this one, including your edits."}
          {confirm === "ai" && " " + cost.confirm}
        </AlertDialogDescription></AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel>Keep my letter</AlertDialogCancel>
          <Button variant="destructive" onClick={() => { setConfirm(null); if (confirm) void run(confirm); }}>
            {confirm === "delete" ? "Delete letter" : "Replace it"}
          </Button>
        </AppDialogFooter>
      </AppDialog>
    </section>
  );
}
