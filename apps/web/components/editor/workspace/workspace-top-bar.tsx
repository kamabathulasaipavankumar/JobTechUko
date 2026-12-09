"use client";

import { RESUME_TITLE_MAX } from "@jobtechuko/shared";
import {
  ArrowLeftIcon,
  BugIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  FileTextIcon,
  GaugeIcon,
  LayoutTemplateIcon,
  LoaderCircleIcon,
  PencilIcon,
  TargetIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

export type RenameOutcome = { ok: true; title: string } | { ok: false; error: string };

/**
 * The workspace top bar: back, the resume title (inline rename), save status,
 * the ATS chip, and the actions. Tailor to job is the screen's one primary
 * button. On phones the secondary actions move into a "More" menu.
 */
export function WorkspaceTopBar({
  title,
  onRename,
  saveStatus,
  atsScore,
  placeholderCount = 0,
  onShowPlaceholder,
  onOpenAnalysis,
  onTailor,
  onOpenTemplates,
  designOpen = false,
  onDownloadPdf,
  downloading,
  onReportBug,
}: {
  title: string;
  onRename: (title: string) => Promise<RenameOutcome>;
  saveStatus: ReactNode;
  atsScore: number;
  /** "[X]"-style placeholders left in the resume (the safety net chip). */
  placeholderCount?: number;
  /** Jump to the first placeholder. */
  onShowPlaceholder?: () => void;
  onOpenAnalysis: () => void;
  onTailor: () => void;
  onOpenTemplates: () => void;
  /** Design mode is open (the Templates button shows it as current). */
  designOpen?: boolean;
  onDownloadPdf: () => void;
  downloading: boolean;
  onReportBug?: () => void;
}) {
  const [editing, setEditing] = useState(false);

  return (
    // Phones: sticky under the app header, except in design mode, where it scrolls away so the
    // preview gets the whole space above the settings panel.
    <div
      className={cn(
        "z-30 border-b bg-background/95 backdrop-blur supports-backdrop-filter:bg-background/80 md:static",
        designOpen ? "relative" : "sticky top-16",
      )}
    >
      <div className="flex min-h-15 flex-wrap items-center gap-x-2 gap-y-0 px-2 py-2 sm:px-4">
        <Link
          href="/dashboard"
          className={buttonVariants({ variant: "ghost", size: "icon", className: "shrink-0" })}
          aria-label="Back to dashboard"
        >
          <ArrowLeftIcon aria-hidden />
        </Link>

        <InlineTitle title={title} editing={editing} setEditing={setEditing} onRename={onRename} />

        {/* One save status: its own line below lg (never squeezed out), inline from lg. */}
        <div className="order-last flex min-h-8 w-full items-center px-2 text-sm lg:order-none lg:w-auto lg:shrink-0 lg:px-0">
          {saveStatus}
        </div>

        <Button
          variant="ghost"
          className="shrink-0 px-2.5 tabular-nums"
          aria-label={`ATS score ${atsScore} out of 100. Open analysis`}
          onClick={onOpenAnalysis}
        >
          <GaugeIcon data-icon="inline-start" aria-hidden />
          <span aria-hidden>
            <span className="hidden sm:inline">ATS </span>
            {atsScore}
          </span>
        </Button>

        {placeholderCount > 0 ? (
          <button
            type="button"
            onClick={onShowPlaceholder}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-highlight px-3 text-sm font-semibold text-highlight-foreground ring-highlight-foreground hover:ring-1 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none md:min-h-8"
          >
            <CircleAlertIcon className="size-4" aria-hidden />
            {placeholderCount} {placeholderCount === 1 ? "placeholder" : "placeholders"} to fill
          </button>
        ) : null}

        <Button className="hidden shrink-0 md:inline-flex" onClick={onTailor}>
          <TargetIcon data-icon="inline-start" aria-hidden />
          Tailor to job
        </Button>

        {/* data-design-opener: where focus returns when design mode closes. */}
        <Button
          variant="outline"
          data-design-opener
          aria-current={designOpen ? "true" : undefined}
          className={cn("hidden shrink-0 md:inline-flex", designOpen && "border-primary bg-accent")}
          onClick={onOpenTemplates}
        >
          <LayoutTemplateIcon data-icon="inline-start" aria-hidden />
          <span className="hidden xl:inline">Templates &amp; settings</span>
          <span className="xl:hidden">Templates</span>
        </Button>

        <DownloadMenu onDownloadPdf={onDownloadPdf} downloading={downloading} />

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="shrink-0 md:hidden" aria-label="More actions" data-design-opener />}>
            <EllipsisVerticalIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={onTailor}>
              <TargetIcon aria-hidden />
              Tailor to job
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onOpenTemplates}>
              <LayoutTemplateIcon aria-hidden />
              Templates &amp; settings
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditing(true)}>
              <PencilIcon aria-hidden />
              Rename
            </DropdownMenuItem>
            {onReportBug ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onReportBug}>
                  <BugIcon aria-hidden />
                  Report a bug
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

function DownloadMenu({ onDownloadPdf, downloading }: { onDownloadPdf: () => void; downloading: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={downloading}
        render={<Button variant="outline" className="shrink-0" aria-label={downloading ? "Preparing PDF" : "Download"} data-tour="download" />}
      >
        {downloading ? (
          <LoaderCircleIcon data-icon="inline-start" className="animate-spin motion-reduce:animate-none" aria-hidden />
        ) : (
          <DownloadIcon data-icon="inline-start" aria-hidden />
        )}
        <span className="hidden sm:inline" aria-hidden>
          {downloading ? "Preparing…" : "Download"}
        </span>
        <ChevronDownIcon data-icon="inline-end" className="hidden sm:block" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem onClick={onDownloadPdf}>
          <DownloadIcon aria-hidden />
          PDF
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          <FileTextIcon aria-hidden />
          <span className="flex flex-1 items-center justify-between gap-2">
            Word (DOCX)
            <span className="text-xs text-muted-foreground">Coming soon</span>
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The title as the page's h1, with a pencil button that turns it into an input. */
function InlineTitle({
  title,
  editing,
  setEditing,
  onRename,
}: {
  title: string;
  editing: boolean;
  setEditing: (editing: boolean) => void;
  onRename: (title: string) => Promise<RenameOutcome>;
}) {
  const pencilRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  // Focus goes back to the pencil once it's rendered again (a frame timer can
  // fire before the re-render, leaving focus on the page body).
  useEffect(() => {
    if (!editing && returnFocus.current) {
      returnFocus.current = false;
      // Only when focus would otherwise be lost (Enter, Esc, Save): a click elsewhere keeps its focus.
      const active = document.activeElement;
      if (!active || active === document.body) pencilRef.current?.focus();
    }
  }, [editing]);

  function stop() {
    returnFocus.current = true;
    setEditing(false);
  }

  if (editing) return <TitleEditor title={title} onRename={onRename} onDone={stop} />;

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <h1 className="min-w-0 truncate font-heading text-base font-semibold sm:text-lg" title={title}>
        {title}
      </h1>
      <Button
        ref={pencilRef}
        variant="ghost"
        size="icon-sm"
        className="hidden shrink-0 md:inline-flex"
        aria-label="Rename resume"
        onClick={() => setEditing(true)}
      >
        <PencilIcon aria-hidden />
      </Button>
    </div>
  );
}

/** Mounted only while renaming, so it always starts from the current title. */
function TitleEditor({
  title,
  onRename,
  onDone,
}: {
  title: string;
  onRename: (title: string) => Promise<RenameOutcome>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputId = useId();
  const errorId = useId();
  // Enter, blur and the buttons can all finish editing: only the first one counts.
  const settled = useRef(false);

  function cancel() {
    settled.current = true;
    onDone();
  }

  async function save() {
    if (settled.current) return;
    const next = draft.trim();
    if (next === title) return cancel();
    if (!next) return setError("Enter a title.");
    settled.current = true;
    setSaving(true);
    const result = await onRename(next);
    setSaving(false);
    if (result.ok) return onDone();
    settled.current = false;
    setError(result.error);
  }

  return (
    <div className="flex min-w-0 flex-1 items-start gap-1">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <label htmlFor={inputId} className="sr-only">
          Resume title
        </label>
        <Input
          id={inputId}
          autoFocus
          value={draft}
          maxLength={RESUME_TITLE_MAX}
          disabled={saving}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          onBlur={() => void save()}
        />
        {error ? (
          <p id={errorId} className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Save title"
        disabled={saving}
        onMouseDown={(e) => e.preventDefault()} // keep the input focused until saved
        onClick={() => void save()}
      >
        {saving ? <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden /> : <CheckIcon aria-hidden />}
      </Button>
      <Button variant="ghost" size="icon" aria-label="Cancel renaming" disabled={saving} onMouseDown={(e) => e.preventDefault()} onClick={cancel}>
        <XIcon aria-hidden />
      </Button>
    </div>
  );
}
