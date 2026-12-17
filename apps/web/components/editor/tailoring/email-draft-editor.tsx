"use client";

import {
  ApplicationEmailEditSchema,
  composeEmail,
  draftIsOutdated,
  gmailLink,
  mailtoLink,
  PRODUCT_NAME,
  scamWarnings,
  signatureLines,
  type ApplicationEmail,
  type Resume,
} from "@jobtechuko/shared";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EllipsisIcon, CircleAlertIcon, CopyIcon, DownloadIcon, FileTextIcon, InfoIcon, MailIcon, RotateCwIcon, SparklesIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type MutableRefObject } from "react";
import { toast } from "sonner";
import { deleteApplicationEmail, saveApplicationEmail } from "@/app/(app)/resume/[id]/email-actions";
import { useAutosave, type SaveResult } from "@/components/editor/use-autosave";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogTitle,
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
} from "@/components/ui/app-dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { BAD_TO, FALLBACK, FALLBACK_SHORT, FALLBACK_TAIL, OUTDATED, OWN_ADDRESS, REPLACED, SOURCE_LABEL, TOO_LONG } from "./email-messages";

type Fields = { to: string; subject: string; body: string; includePhone: boolean };
type FieldName = "to" | "subject" | "body";

const fieldsOf = (draft: ApplicationEmail): Fields => ({
  to: draft.to ?? "",
  subject: draft.subject,
  body: draft.body,
  includePhone: draft.includePhone,
});

/** Per-field messages, as the save action words them. */
function fieldErrors(fields: Fields): Partial<Record<FieldName, string>> {
  const parsed = ApplicationEmailEditSchema.safeParse(fields);
  if (parsed.success) return {};
  const out: Partial<Record<FieldName, string>> = {};
  for (const issue of parsed.error.issues) {
    const name = issue.path[0] as FieldName;
    out[name] ??= name === "to" ? BAD_TO : name === "subject" ? "Write a subject on one line." : "Write the email before saving.";
  }
  return out;
}

/**
 * One stored draft (mounted per draft: `key={createdAt}`): To, Subject and
 * Body, autosaved (1 s) through `saveApplicationEmail`, which writes only if
 * this draft is still the stored one; the read-only signature with "Include
 * my phone number"; the notices (AI not used, resume changed, scam); the
 * send steps (the student sends it: the app never does); Delete.
 *
 * Nothing here logs: the address and the text stay in the browser and the
 * draft's own column.
 */
export function EmailDraftEditor({
  generation,
  resumeId,
  doc,
  draft,
  resumeUpdatedAt,
  company,
  feeWarning,
  candidates,
  onDownloadPdf,
  flushRef,
  onEdited,
  onDeleted,
}: {
  generation: {
    disabled: boolean;
    cost: { text: string; none: boolean };
    request: (mode: "ai" | "template") => void;
    opener: React.RefObject<HTMLButtonElement | null>;
  };
  resumeId: string;
  doc: Resume;
  draft: ApplicationEmail;
  /** The copy's newest `updated_at` (the page load, or the editor's last save). */
  resumeUpdatedAt: string;
  company: string | null;
  feeWarning: string | null;
  candidates: readonly string[];
  onDownloadPdf: () => void;
  /** Lets "Draft again" save pending edits first. */
  flushRef: MutableRefObject<() => Promise<boolean>>;
  /** Every edit: the parent keeps the recipient and the phone choice for Draft again. */
  onEdited: (fields: { to: string; includePhone: boolean }) => void;
  onDeleted: () => void;
}) {
  const ids = useId();
  const [fields, setFields] = useState<Fields>(() => fieldsOf(draft));
  const [touched, setTouched] = useState<ReadonlySet<FieldName>>(new Set());
  const [conflict, setConflict] = useState(false);
  const conflictRef = useRef(false);

  const save = useCallback(
    async (next: Fields): Promise<SaveResult> => {
      if (conflictRef.current) return { ok: false, error: REPLACED };
      const result = await saveApplicationEmail(resumeId, draft.createdAt, next);
      if (!result.ok && result.code === "replaced") {
        conflictRef.current = true;
        setConflict(true);
      }
      return result.ok ? { ok: true, savedAt: result.savedAt } : { ok: false, error: result.error };
    },
    [draft.createdAt, resumeId],
  );
  const autosave = useAutosave<Fields>(save, 1000);
  useEffect(() => {
    flushRef.current = async () => {
      const invalid = Object.keys(fieldErrors(fields)) as FieldName[];
      if (invalid.length) {
        setTouched(new Set(invalid));
        return false;
      }
      return autosave.flushAndWait();
    };
  }, [autosave, fields, flushRef]);

  const errors = useMemo(() => fieldErrors(fields), [fields]);
  const shownErrors = Object.fromEntries(Object.entries(errors).filter(([k]) => touched.has(k as FieldName))) as Partial<
    Record<FieldName, string>
  >;
  const change = (patch: Partial<Fields>) => {
    const next = { ...fields, ...patch };
    setFields(next);
    onEdited({ to: next.to, includePhone: next.includePhone });
    if (Object.keys(fieldErrors(next)).length === 0) autosave.schedule(next);
  };
  const blur = (name: FieldName) => setTouched((t) => (t.has(name) ? t : new Set(t).add(name)));

  // What Copy and the links carry: the student's text plus the signature (the To only when it is an address).
  const composed = useMemo(
    () => composeEmail({ ...fields, to: errors.to ? null : fields.to.trim() || null }, doc),
    [doc, errors.to, fields],
  );
  const gmail = gmailLink(composed);
  const mailto = mailtoLink(composed);
  const signature = signatureLines(doc, fields.includePhone);
  const hasPhone = Boolean(doc.personal.phone);
  const own = isOwnAddress(fields.to, doc);
  // The student's own address gets a gentle note instead (never both).
  const freeMail = own ? undefined : scamWarnings({ recipient: errors.to ? null : fields.to.trim(), jd: "", company }).find((w) => w.kind === "freeMail");
  const outdated = draftIsOutdated(draft, resumeUpdatedAt);
  const fallback = draft.source === "template" && draft.templateReason && draft.templateReason !== "chosen" ? draft.templateReason : null;

  const copy = async (what: "Subject" | "Body" | "All", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(what === "All" ? "Email copied: To, Subject and Body" : `${what} copied`);
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
    }
  };

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleted = useRef(false);
  const remove = async () => {
    setDeleting(true);
    const result = await deleteApplicationEmail(resumeId, draft.createdAt).catch(() => ({
      ok: false as const,
      error: "Couldn't delete the draft. Check your connection and try again.",
      code: undefined,
    }));
    setDeleting(false);
    if (!result.ok) {
      setDeleteOpen(false);
      if (result.code === "replaced") {
        conflictRef.current = true;
        setConflict(true);
      } else toast.error(result.error);
      return;
    }
    deleted.current = true;
    setDeleteOpen(false);
    toast.success("Email draft deleted.");
    onDeleted();
  };

  const status = autosave.status;
  const invalid = Object.keys(errors).length > 0;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
      <p data-email-source={draft.source} className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 font-medium text-muted-foreground">
          {draft.source === "ai" ? <SparklesIcon className="size-3.5" aria-hidden /> : <FileTextIcon className="size-3.5" aria-hidden />}
          {SOURCE_LABEL[draft.source]}
        </span>{" "}
        {fallback ? <span className="text-muted-foreground">AI wasn&apos;t used: {FALLBACK_SHORT[fallback]}</span> : null}
      </p>
      <p role="status" aria-live="polite" aria-atomic="true" data-email-save={status.kind} className="flex min-h-11 flex-wrap items-center gap-2 text-sm text-muted-foreground">
        {conflict ? (
          "Not saved: a newer draft exists."
        ) : invalid && touched.size > 0 ? (
          "Fix the highlighted field to save."
        ) : status.kind === "pending" || status.kind === "saving" ? (
          "Saving…"
        ) : status.kind === "error" ? (
          <>
            <span className="text-destructive">Couldn&apos;t save.</span>
            <Button variant="outline" size="sm" onClick={autosave.retry}>
              Retry
            </Button>
          </>
        ) : (
          "Saved"
        )}
      </p>

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button ref={generation.opener} variant="ghost" size="icon" className="min-w-11" aria-label="More email actions" />}>
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60 [&_[role=menuitem]]:min-h-11">
            <DropdownMenuItem disabled={generation.disabled || generation.cost.none || conflict} onClick={() => generation.request("ai")}>
              <SparklesIcon /><span>Regenerate with AI<small className="block text-muted-foreground">{generation.cost.text}</small></span>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={generation.disabled || conflict} onClick={() => generation.request("template")}>
              <FileTextIcon />Use free template
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void copy("All", composed.all)}><CopyIcon />Copy entire email</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}><Trash2Icon />Delete draft</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {fallback ? (
        <div role="note" data-email-fallback={fallback} className="flex items-start gap-3 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">AI wasn&apos;t used. </span>
            {FALLBACK[fallback]} {FALLBACK_TAIL}
          </p>
        </div>
      ) : null}
      {outdated ? (
        <div role="note" data-email-outdated="" className="flex items-start gap-3 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>{OUTDATED}</p>
        </div>
      ) : null}
      {conflict ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive sm:flex-row sm:items-center">
          <p className="flex flex-1 items-start gap-2">
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{REPLACED}</span>
          </p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            <RotateCwIcon data-icon="inline-start" aria-hidden />
            Reload
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${ids}-to`} className="text-sm font-medium">
          To (optional)
        </label>
        <Input
          id={`${ids}-to`}
          type="email"
          inputMode="email"
          autoComplete="off"
          spellCheck={false}
          value={fields.to}
          placeholder="hr@company.com"
          aria-invalid={Boolean(shownErrors.to)}
          aria-describedby={cn(`${ids}-to-hint`, shownErrors.to && `${ids}-to-error`, freeMail && `${ids}-to-warn`, own && `${ids}-to-own`)}
          onChange={(e) => change({ to: e.target.value })}
          onBlur={() => blur("to")}
        />
        <p id={`${ids}-to-hint`} className="text-xs text-muted-foreground">
          Verify the recipient before sending.
        </p>
        <RecipientChoices candidates={candidates} current={fields.to} onPick={(to) => change({ to })} />
        {shownErrors.to ? <FieldError id={`${ids}-to-error`} message={shownErrors.to} /> : null}
        {freeMail ? <Warning id={`${ids}-to-warn`} message={freeMail.message} /> : null}
        {own ? <OwnAddressNote id={`${ids}-to-own`} /> : null}
      </div>
      {feeWarning ? <Warning message={feeWarning} /> : null}

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={`${ids}-subject`} className="text-sm font-medium">Subject</label>
          <Button variant="ghost" size="sm" aria-label="Copy Subject" onClick={() => void copy("Subject", composed.subject)}>
            <CopyIcon />Copy
          </Button>
        </div>
        <Input
          id={`${ids}-subject`}
          value={fields.subject}
          aria-invalid={Boolean(shownErrors.subject)}
          aria-describedby={shownErrors.subject ? `${ids}-subject-error` : undefined}
          onChange={(e) => change({ subject: e.target.value })}
          onBlur={() => blur("subject")}
        />
        {shownErrors.subject ? <FieldError id={`${ids}-subject-error`} message={shownErrors.subject} /> : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor={`${ids}-body`} className="text-sm font-medium">Message</label>
          <Button variant="ghost" size="sm" aria-label="Copy Message" onClick={() => void copy("Body", composed.body)}>
            <CopyIcon />Copy
          </Button>
        </div>
        <div className="overflow-hidden rounded-lg border bg-background focus-within:ring-2 focus-within:ring-primary">
        <Textarea
          id={`${ids}-body`}
          value={fields.body}
          rows={6}
          className="max-h-64 break-words rounded-none border-0 shadow-none"
          aria-invalid={Boolean(shownErrors.body)}
          aria-describedby={cn(`${ids}-body-hint`, shownErrors.body && `${ids}-body-error`)}
          onChange={(e) => change({ body: e.target.value })}
          onBlur={() => blur("body")}
        />
        <span className="sr-only" id={`${ids}-body-hint`}>Signature added from your resume</span>
        <p className="border-t border-dashed px-3 py-2 text-sm break-words whitespace-pre-line" data-email-signature="">
          {signature.join("\n")}
        </p>
        </div>
        {shownErrors.body ? <FieldError id={`${ids}-body-error`} message={shownErrors.body} /> : null}
        <label className={cn("flex min-h-11 items-center gap-2", hasPhone ? "cursor-pointer" : "text-muted-foreground")}>
          <input
            type="checkbox"
            checked={fields.includePhone && hasPhone}
            disabled={!hasPhone}
            onChange={(e) => change({ includePhone: e.target.checked })}
            className="size-4 shrink-0 accent-primary"
          />
          Include my phone number
          {hasPhone ? null : <span className="text-xs">(your resume has none)</span>}
        </label>
      </div>

      <section aria-labelledby={`${ids}-send`} className="flex flex-col gap-2 border-t pt-3">
        <h3 id={`${ids}-send`} className="font-heading text-base font-semibold">
          Ready to apply?
        </h3>
        <ol className="flex flex-col gap-4 text-sm">
          <Step n={1} title="Download your tailored resume">
            <Button variant="outline" onClick={onDownloadPdf} className="self-start">
              <DownloadIcon data-icon="inline-start" aria-hidden />
              Download PDF
            </Button>
          </Step>
          <Step n={2} title="Open your email app">
            <div className="flex flex-wrap gap-2">
              <MailButton link={gmail} label="Gmail" describedBy={`${ids}-too-long`} external />
              <MailButton link={mailto} label="Mail app" describedBy={`${ids}-too-long`} />
              <Button variant="ghost" onClick={() => void copy("All", composed.all)}>Copy all</Button>
            </div>
            {!gmail.ok || !mailto.ok ? (
              <p id={`${ids}-too-long`} className="text-xs text-muted-foreground">
                {TOO_LONG}
              </p>
            ) : null}
          </Step>
        </ol>
        <p className="text-sm text-muted-foreground">Attach the downloaded PDF before sending. {PRODUCT_NAME} never sends email for you.</p>
      </section>

      <AppDialog
        alert
        size="sm"
        open={deleteOpen}
        busy={deleting}
        onOpenChange={setDeleteOpen}
        // After a delete the button is gone: the card's heading takes focus (onDeleted).
        finalFocus={() => !deleted.current}
      >
        <AppDialogHeader>
          <AlertDialogTitle>Delete this email draft?</AlertDialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <AlertDialogDescription>Your tailored resume and its job stay as they are. You can draft a new email any time.</AlertDialogDescription>
        </AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
            {deleting ? "Deleting…" : "Delete draft"}
          </Button>
        </AppDialogFooter>
      </AppDialog>
    </div>
  );
}

/** Addresses found in the job post: one tap fills "To". Never prefilled unless the server said it is safe. */
export function RecipientChoices({
  candidates,
  current,
  onPick,
}: {
  candidates: readonly string[];
  current: string;
  onPick: (email: string) => void;
}) {
  if (candidates.length < 2) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-muted-foreground">Found in the job post:</span>
      <ul className="flex flex-wrap gap-2" aria-label="Addresses found in the job post">
        {candidates.map((email) => (
          <li key={email} className="max-w-full">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={current.trim().toLowerCase() === email}
              aria-label={`Use ${email}`}
              className="h-auto min-h-11 max-w-full break-all whitespace-normal"
              onClick={() => onPick(email)}
            >
              {email}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
        <span className="font-medium">
          <span className="sr-only">Step {n}: </span>
          {title}
        </span>
        {children}
      </div>
    </li>
  );
}

function MailButton({
  link,
  label,
  describedBy,
  external,
}: {
  link: ReturnType<typeof gmailLink>;
  label: string;
  describedBy: string;
  external?: boolean;
}) {
  if (!link.ok) {
    return (
      <Button variant="outline" disabled aria-describedby={describedBy}>
        <MailIcon data-icon="inline-start" aria-hidden />
        {label}
      </Button>
    );
  }
  return (
    <a
      href={link.href}
      className={buttonVariants({ variant: "outline" })}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      <MailIcon data-icon="inline-start" aria-hidden />
      {label}
      {external ? <span className="sr-only"> (opens in a new tab)</span> : null}
    </a>
  );
}

/** To is the resume's own email (case-insensitive, spaces ignored). */
export function isOwnAddress(to: string, resume: Resume): boolean {
  const value = to.trim().toLowerCase();
  return value !== "" && value === resume.personal.email.trim().toLowerCase();
}

/** A gentle note, not an error: sending to yourself is a fine test; nothing is blocked. */
export function OwnAddressNote({ id }: { id: string }) {
  return (
    <p id={id} role="note" data-own-address="" className="flex items-start gap-2 rounded-xl bg-muted p-3 text-sm">
      <InfoIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span>{OWN_ADDRESS}</span>
    </p>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-start gap-1.5 text-sm text-destructive">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      {message}
    </p>
  );
}

function Warning({ id, message }: { id?: string; message: string }) {
  return (
    <p id={id} role="note" className="flex items-start gap-2 rounded-xl bg-highlight p-3 text-sm text-highlight-foreground">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="max-h-64 break-words rounded-none border-0 shadow-none">{message}</span>
    </p>
  );
}
