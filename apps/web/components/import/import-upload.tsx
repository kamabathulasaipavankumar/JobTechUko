"use client";

import { requestConsent } from "@/components/consent/request-consent";

import {
  IMPORT_PASTE_MAX_CHARS,
  formatResetDate,
  formatUploadLimit,
  type ImportResponse,
  type ImportResult,
} from "@jobtechuko/shared";
import { ClipboardPasteIcon, FileUpIcon, InfoIcon, LoaderCircleIcon, ShieldCheckIcon } from "lucide-react";
import { useId, useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { FileDropZone } from "./file-drop-zone";

export type ImportUsage = { used: number; limit: number; credits: number; nextReset: string };

const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";

/** POST /api/import. Never throws: every failure becomes a message. */
async function requestImport(body: FormData): Promise<ImportResponse> {
  let response: Response;
  try {
    response = await fetch("/api/import", { method: "POST", body });
  } catch {
    return { ok: false, code: "ai", error: NETWORK_ERROR };
  }
  try {
    return (await response.json()) as ImportResponse;
  } catch {
    // e.g. the hosting platform's own 413 page for an oversized body.
    return response.status === 413
      ? { ok: false, code: "too_large", error: `That file is larger than ${formatUploadLimit()}. Please choose a smaller one.` }
      : { ok: false, code: "ai", error: "Something went wrong. Please try again." };
  }
}

export function ImportUpload({
  usage,
  initialSource,
  onParsed,
}: {
  usage: ImportUsage | null;
  initialSource: "upload" | "paste";
  onParsed: (result: ImportResult) => void;
}) {
  const [source, setSource] = useState(initialSource);
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pasteId = useId();
  const errorId = useId();
  const quotaId = useId();

  const ready = source === "upload" ? file !== null : text.trim().length > 0;
  const left = usage ? Math.max(0, usage.limit - usage.used) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!ready || pending) return;
    setPending(true);
    setError(null);
    const body = new FormData();
    if (source === "upload" && file) body.append("file", file);
    else body.append("text", text);
    const result = await requestImport(body);
    setPending(false);
    if (result.ok) onParsed({ layoutSkipReason: result.layoutSkipReason, usageId: result.usageId, resume: result.resume, warnings: result.warnings, dropped: result.dropped });
    else if (!requestConsent(result.code)) setError(result.error);
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Import your resume"
        description="Upload your existing resume and we'll copy its details into a new resume you can edit. You'll check everything before it's saved."
      />

      <form onSubmit={submit} className="flex flex-col gap-6" aria-describedby={quotaId} noValidate>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 font-heading text-base font-semibold">How do you want to import it?</legend>
          <div className="grid grid-cols-2 gap-3">
            <SourceOption
              name="import-source"
              value="upload"
              checked={source === "upload"}
              onChange={() => setSource("upload")}
              icon={<FileUpIcon className="size-4" aria-hidden />}
              label="Upload a file"
              disabled={pending}
            />
            <SourceOption
              name="import-source"
              value="paste"
              checked={source === "paste"}
              onChange={() => setSource("paste")}
              icon={<ClipboardPasteIcon className="size-4" aria-hidden />}
              label="Paste text"
              disabled={pending}
            />
          </div>
        </fieldset>

        {source === "upload" ? (
          <FileDropZone
            file={file}
            onFileChange={(next) => {
              setFile(next);
              setError(null);
            }}
            fileNote="ready to import"
            disabled={pending}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor={pasteId}>Your resume text</Label>
            <Textarea
              id={pasteId}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              rows={10}
              maxLength={IMPORT_PASTE_MAX_CHARS}
              disabled={pending}
              placeholder="Paste everything from your resume: name, education, projects, skills…"
              aria-describedby={error ? errorId : undefined}
            />
            <p className="text-xs text-muted-foreground">Works with text copied from a PDF, Word or LinkedIn.</p>
          </div>
        )}

        <div id={quotaId} className="flex flex-col gap-3 rounded-xl bg-muted p-4 text-sm">
          <p className="flex items-start gap-2">
            <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {left === null
                ? "Reading your resume uses 1 import from this month's allowance."
                : left > 0
                  ? `Reading your resume uses 1 of your ${left} import${left === 1 ? "" : "s"} left this month.`
                  : usage && usage.credits > 0
                    ? "You've used this month's imports, so this uses 1 top-up credit."
                    : `You've used this month's imports. They reset on ${formatResetDate(usage!.nextReset)}.`}{" "}
              Scanned files, files we can&apos;t read and failed attempts don&apos;t count. Once your resume is read, the
              import counts even if you cancel the review.
            </span>
          </p>
          <p className="flex items-start gap-2">
            <ShieldCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Your file is read in memory and never stored. Your email, phone number and links are hidden from the AI.
            </span>
          </p>
        </div>

        {error ? (
          <p id={errorId} role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start" disabled={!ready || pending}>
            {pending ? (
              <LoaderCircleIcon data-icon="inline-start" className="animate-spin motion-reduce:animate-none" aria-hidden />
            ) : null}
            {pending ? "Reading your resume…" : "Read my resume"}
          </Button>
          <p className="sr-only" role="status" aria-live="polite">
            {pending ? "Reading your resume. This can take up to a minute." : ""}
          </p>
        </div>
      </form>
    </div>
  );
}

function SourceOption({
  name,
  value,
  checked,
  onChange,
  icon,
  label,
  disabled,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  icon: React.ReactNode;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm font-medium transition-colors duration-150",
        "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
        checked ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted",
        disabled && "cursor-not-allowed opacity-60",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="sr-only" />
      {icon}
      {label}
    </label>
  );
}
