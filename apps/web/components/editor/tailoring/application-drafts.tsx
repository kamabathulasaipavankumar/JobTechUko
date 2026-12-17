"use client";

import { ApplicationEmailEditSchema, type ApplicationEmail, type ApplicationEmailResponse, type Resume } from "@jobtechuko/shared";
import { ChevronDownIcon, FileTextIcon, LoaderCircleIcon, MailIcon, SparklesIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { readApplicationEmail } from "@/app/(app)/resume/[id]/email-actions";
import { requestConsent } from "@/components/consent/request-consent";
import { ErrorNote } from "@/components/tailor/tailor-action";
import { Button } from "@/components/ui/button";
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
import type { EmailContext } from "@/lib/application-email/context";
import { focusApplicationDrafts } from "@/lib/application-email/open-drafts";
import { APPLICATION_DRAFTS_ID } from "@/lib/editor-href";
import { EmailDraftEditor, isOwnAddress, OwnAddressNote, RecipientChoices } from "./email-draft-editor";
import {
  aiCost,
  BAD_TO,
  CANCELLED,
  GENERIC,
  IN_PROGRESS,
  JOB_GONE,
  NETWORK,
  RESUME_NOT_SAVED,
  SAVED_ANYWAY,
} from "./email-messages";
import { EmailProgress } from "./email-progress";

type Mode = "template" | "ai";

/**
 * "Application email" on a tailored copy's Tailoring view: the email that
 * goes with the application, made from this copy and its job.
 *
 * - No draft: To (the safe prefill, the addresses found in the job post, or
 *   empty), [Free template] (no allowance) and [Draft with AI] (its cost and
 *   what's left). Both outline: "Tailor to job" stays the only primary button.
 * - Drafting with AI: the progress AppDialog with Cancel. After a Cancel the
 *   stored draft is read again: once the model had answered it was saved (and
 *   counted), and it shows.
 * - A draft: `EmailDraftEditor`, plus Draft again (always asks first).
 *
 * The resume is saved first (the route reads the saved copy). The app never
 * sends email, and nothing here logs addresses or text.
 */
export function ApplicationDrafts({
  resumeId,
  doc,
  email,
  resumeSavedAt,
  flushAndWait,
  onDownloadPdf,
}: {
  resumeId: string;
  doc: Resume;
  email: EmailContext;
  /** The editor's last autosave time: newer than the draft means "Your resume changed after this draft was made". */
  resumeSavedAt: string | null;
  flushAndWait: () => Promise<boolean>;
  onDownloadPdf: () => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const ids = useId();
  const router = useRouter();
  const [draft, setDraft] = useState<ApplicationEmail | null>(email.draft);
  const [to, setTo] = useState(email.draft ? email.draft.to ?? "" : email.prefill ?? "");
  const [toError, setToError] = useState<string | null>(null);
  const [busy, setBusy] = useState<Mode | null>(null);
  const [progress, setProgress] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Mode | null>(null);
  const controller = useRef<AbortController | null>(null);
  const aiButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const flushDraft = useRef<() => Promise<boolean>>(async () => true);
  // The open draft's recipient and phone choice (kept when drafting again).
  const current = useRef({ to: email.draft?.to ?? "", includePhone: email.draft?.includePhone ?? true });

  // Arriving from "Next: draft an application email": bring the card into view.
  useEffect(() => {
    if (window.location.hash === `#${APPLICATION_DRAFTS_ID}`) focusApplicationDrafts();
  }, []);

  const cost = aiCost(email.usage);
  const resumeUpdatedAt = resumeSavedAt && resumeSavedAt > email.updatedAt ? resumeSavedAt : email.updatedAt;

  const show = (next: ApplicationEmail) => {
    current.current = { to: next.to ?? "", includePhone: next.includePhone };
    setDraft(next);
    setTo(next.to ?? "");
  };

  const request = (mode: Mode) => {
    if (draft) setConfirm(mode);
    else void generate(mode);
  };

  async function generate(mode: Mode) {
    if (controller.current) return;
    setError(null);
    setToError(null);
    // The student's recipient is kept when drafting again; an unfinished address is never sent.
    const recipient = (draft ? current.current.to : to).trim();
    if (!draft && recipient && !ApplicationEmailEditSchema.shape.to.safeParse(recipient).success) {
      setToError(BAD_TO);
      return;
    }
    const before = draft;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(mode);
    try {
      if (before && !(await flushDraft.current())) {
        setError("Draft unchanged. Fix invalid fields or retry saving before generating again.");
        return;
      }
      if (!(await flushAndWait())) {
        setError(RESUME_NOT_SAVED);
        return;
      }
      if (mode === "ai") setProgress(true);
      const response = await fetch(`/api/resume/${resumeId}/application-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          previousCreatedAt: before?.createdAt,
          to: ApplicationEmailEditSchema.shape.to.safeParse(recipient).success ? recipient : "",
          includePhone: before ? current.current.includePhone : true,
        }),
        signal: abort.signal,
      });
      const json = (await response.json().catch(() => null)) as ApplicationEmailResponse | null;
      if (response.ok && json?.ok) {
        show(json.draft);
        if (json.draft.source === "ai") toast.success("Email drafted. Read it through, then send it yourself.");
        if (mode === "ai") router.refresh(); // the usage pill and "N left"
        heading.current?.focus({ preventScroll: true });
        return;
      }
      if (json && !json.ok && json.code === "replaced") return setError(json.error);
      if (response.status === 409) return setError(IN_PROGRESS);
      if (!json?.ok && requestConsent(json?.code)) return;
      setError(json && !json.ok ? json.error : GENERIC);
    } catch {
      if (abort.signal.aborted) await afterCancel(before);
      else setError(NETWORK);
    } finally {
      controller.current = null;
      setBusy(null);
      setProgress(false);
      setCancelling(false);
    }
  }

  /** Cancel stops the request; a draft the model had already finished was saved and counted, so look. */
  async function afterCancel(before: ApplicationEmail | null) {
    const stored = await readApplicationEmail(resumeId).catch(() => null);
    if (!stored || !stored.ok) {
      toast.error(stored?.error ?? "Couldn't check for a saved draft. Reload the page to see it.");
      return;
    }
    if (stored.draft && stored.draft.createdAt !== before?.createdAt) {
      show(stored.draft);
      toast.info(SAVED_ANYWAY);
      router.refresh();
    } else toast(CANCELLED);
  }

  const cancel = () => {
    setCancelling(true);
    controller.current?.abort();
  };

  const disabled = busy !== null || !email.jobAvailable;

  return (
    <section
      id={APPLICATION_DRAFTS_ID}
      aria-labelledby={`${ids}-heading`}
      className="flex scroll-mt-4 flex-col gap-2 rounded-xl border bg-card p-4 shadow-sm sm:p-5"
    >
      <div className="flex items-center gap-2">
        <MailIcon className="size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 id={`${ids}-heading`} ref={heading} tabIndex={-1}
            className="font-heading text-lg font-bold outline-none">Application email</h2>
          <p className="break-words text-sm text-muted-foreground">{[email.role, email.company].filter(Boolean).join(" · ")}</p>
        </div>
        <Button variant="ghost" size="icon" className="min-h-11 min-w-11" aria-expanded={expanded} aria-controls={ids}
          aria-label={expanded ? "Collapse application email" : "Expand application email"} onClick={() => setExpanded(!expanded)}>
          <ChevronDownIcon className={expanded ? "rotate-180" : ""} />
        </Button>
      </div>
      <div id={ids} hidden={!expanded} className="flex flex-col gap-3 [&_button]:min-h-11 [&_button]:min-w-11 [&_input[type=email]]:min-h-11 [&_input[type=text]]:min-h-11 [&_a]:min-h-11">
      {draft === null ? (
        <>

          {email.jobAvailable ? (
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
                value={to}
                placeholder="hr@company.com"
                aria-invalid={Boolean(toError)}
                aria-describedby={[`${ids}-to-hint`, toError && `${ids}-to-error`, isOwnAddress(to, doc) && `${ids}-to-own`].filter(Boolean).join(" ")}
                onChange={(e) => {
                  setTo(e.target.value);
                  setToError(null);
                }}
              />
              <p id={`${ids}-to-hint`} className="text-xs text-muted-foreground">
                {email.prefill && to === email.prefill
                  ? "Filled in from the job post. Check it before you send."
                  : email.candidates.length > 1
                    ? "Pick the address the job post says to apply to, or type one."
                    : "You can add the address later."}
              </p>
              <RecipientChoices candidates={email.candidates} current={to} onPick={(next) => setTo(next)} />
              {toError ? (
                <p id={`${ids}-to-error`} className="text-sm text-destructive">
                  {toError}
                </p>
              ) : null}
              {isOwnAddress(to, doc) ? <OwnAddressNote id={`${ids}-to-own`} /> : null}
            </div>
          ) : null}
          {email.feeWarning && email.jobAvailable ? (
            <p role="note" className="rounded-xl bg-highlight p-3 text-sm text-highlight-foreground">
              {email.feeWarning}
            </p>
          ) : null}
        </>
      ) : (
        <EmailDraftEditor
          key={draft.createdAt}
          resumeId={resumeId}
          doc={doc}
          draft={draft}
          resumeUpdatedAt={resumeUpdatedAt}
          company={email.company}
          feeWarning={email.feeWarning}
          candidates={email.candidates}
          onDownloadPdf={onDownloadPdf}
          opener={aiButton}
          generation={{ disabled, cost, request }}
          flushRef={flushDraft}
          onEdited={(fields) => {
            current.current = fields;
          }}
          onDeleted={() => {
            setDraft(null);
            heading.current?.focus();
          }}
        />
      )}

      {error ? <ErrorNote message={error} /> : null}

      {!draft && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Button variant="outline" disabled={disabled} onClick={() => request("template")} aria-describedby={`${ids}-free`}>
              {busy === "template" ? (
                <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden />
              ) : (
                <FileTextIcon data-icon="inline-start" aria-hidden />
              )}
              Use free template
            </Button>
            <p id={`${ids}-free`} className="text-xs text-muted-foreground">
              Unlimited
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Button
              ref={aiButton}
              variant="outline"
              disabled={disabled || cost.none}
              onClick={() => request("ai")}
              aria-describedby={`${ids}-cost`}
            >
              <SparklesIcon data-icon="inline-start" aria-hidden />
              Draft with AI
            </Button>
            <p id={`${ids}-cost`} className="text-xs text-muted-foreground">
              {cost.text}
            </p>
          </div>
        </div>
      )}
        {!email.jobAvailable ? <p className="text-sm text-muted-foreground">{JOB_GONE}</p> : null}
      </div>

      <EmailProgress open={progress} cancelling={cancelling} onCancel={cancel} opener={aiButton} />

      <AppDialog alert size="sm" open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AppDialogHeader>
          <AlertDialogTitle>Replace this draft?</AlertDialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <AlertDialogDescription>
            A new draft replaces this one, including your edits. Your recipient is kept.
            {confirm === "ai" ? " " + cost.confirm : null}
          </AlertDialogDescription>
        </AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel>Keep my draft</AlertDialogCancel>
          <Button
            variant="destructive"
            onClick={() => {
              const mode = confirm;
              setConfirm(null);
              if (mode) void generate(mode);
            }}
          >
            Replace it
          </Button>
        </AppDialogFooter>
      </AppDialog>
    </section>
  );
}
