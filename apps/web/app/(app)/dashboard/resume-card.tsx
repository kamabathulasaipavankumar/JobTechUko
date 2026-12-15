"use client";

import { editorHref } from "@/lib/editor-href";
import {
  ATS_BAND_LABEL,
  atsBand,
  jobLine,
  tailoredForLabel,
} from "@jobtechuko/shared";
import { ResumeTemplate, getTemplateSpec } from "@jobtechuko/templates";
import {
  CircleAlertIcon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  FilePenLineIcon,
  FileTextIcon,
  FileSymlinkIcon,
  InfoIcon,
  PencilIcon,
  SparklesIcon,
  TargetIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { BAND_BADGE, ProgressRing } from "@/components/dashboard/progress-ring";
import { downloadResumePdf } from "@/components/resume/download-pdf";
import { PlaceholderDownloadDialog } from "@/components/resume/placeholder-download-dialog";
import { ScaledPage } from "@/components/resume/scaled-page";
import {
  AppDialog, AppDialogBody,
  AlertDialogCancel,
  AlertDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/app-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useHydrated } from "@/lib/use-hydrated";
import { tailorHref } from "@/lib/tailor-href";
import { cn } from "@/lib/utils";
import { duplicateResume, renameResume } from "./actions";
import { usePendingDeletes } from "./pending-deletes";
import type { DashboardItem } from "./types";

export const SURFACE = "rounded-xl border bg-card shadow-sm";
/** Edit: a tinted primary, so "New resume" stays the screen's only solid primary button. */
const TINTED_PRIMARY = "bg-accent text-accent-foreground ring-1 ring-primary/25 hover:bg-accent hover:ring-primary/50";

const pagesLabel = (n: number) => (n === 1 ? "1 page" : `${n} pages`);
const placeholdersLabel = (n: number) => (n === 1 ? "1 placeholder to fill" : `${n} placeholders to fill`);

/**
 * Card actions shared by the grid card and the list row: inline rename,
 * duplicate, download (asks first when placeholders are left), delete
 * (confirmation, then Undo for 6s).
 */
function useCardActions(item: DashboardItem) {
  const router = useRouter();
  const { remove } = usePendingDeletes();
  const [renaming, setRenaming] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [placeholderOpen, setPlaceholderOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const baseId = item.tailored?.base?.id;

  const download = () => {
    toast.promise(downloadResumePdf(item.id), {
      loading: "Preparing your PDF…",
      success: "PDF downloaded",
      error: (e: unknown) => (e instanceof Error ? e.message : "Couldn't download the PDF. Please try again."),
    });
  };

  return {
    busy,
    renaming,
    setRenaming,
    menu: {
      onRename: () => setRenaming(true),
      onDuplicate: () =>
        startTransition(async () => {
          const result = await duplicateResume(item.id);
          if (result.ok) toast.success("Resume duplicated");
          else toast.error(result.error ?? "Couldn't duplicate the resume. Please try again.");
        }),
      // Placeholders are checked BEFORE downloading (the card knows how many are left).
      onDownload: () => ((item.card?.placeholders ?? 0) > 0 ? setPlaceholderOpen(true) : download()),
      // A tailored copy is tailored again from its base, for the same job.
      onTailor: () => router.push(baseId ? tailorHref(baseId, item.tailored?.job.id) : tailorHref(item.id)),
      onViewJob: item.tailored ? () => router.push(tailorHref(item.id)) : undefined,
      onOpenBase: baseId ? () => router.push(`/resume/${baseId}`) : undefined,
      onDelete: () => setDeleteOpen(true),
    },
    dialogs: (
      <>
        <AppDialog alert size="sm" open={deleteOpen} onOpenChange={setDeleteOpen}>
          <AppDialogHeader>
            <AlertDialogTitle>Delete “{item.title}”?</AlertDialogTitle>
          </AppDialogHeader>
          <AppDialogBody>
            <AlertDialogDescription>
              The resume and its AI feedback are deleted. You can undo for a few seconds.
            </AlertDialogDescription>
          </AppDialogBody>
          <AppDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={() => {
                setDeleteOpen(false);
                remove(item.id, item.title);
              }}
            >
              Delete
            </Button>
          </AppDialogFooter>
        </AppDialog>
        <PlaceholderDownloadDialog
          open={placeholderOpen}
          onOpenChange={setPlaceholderOpen}
          count={item.card?.placeholders ?? 0}
          token={item.card?.firstPlaceholder ?? null}
          fillLabel="Open to fill"
          onFill={() => router.push(`/resume/${item.id}?fill=1`)}
          onDownloadAnyway={download}
        />
      </>
    ),
  };
}

type MenuHandlers = ReturnType<typeof useCardActions>["menu"];

function CardMenu({ title, busy, handlers }: { title: string; busy: boolean; handlers: MenuHandlers }) {
  const hydrated = useHydrated();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={busy || !hydrated}
        render={
          <Button
            variant="outline"
            size="icon-sm"
            className="bg-card"
            aria-label={`More actions for ${title}`}
            data-tour="resume-menu"
          />
        }
      >
        <EllipsisIcon aria-hidden />
      </DropdownMenuTrigger>
      {/* An exiting portal can survive a dashboard round trip. Remove its actions
          from the accessibility tree as soon as the menu closes. */}
      <DropdownMenuContent align="end" className="min-w-56 data-closed:hidden">
        <DropdownMenuItem onClick={handlers.onDuplicate}>
          <CopyIcon aria-hidden />
          Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlers.onRename}>
          <PencilIcon aria-hidden />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlers.onDownload}>
          <DownloadIcon aria-hidden />
          Download PDF
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlers.onTailor}>
          <TargetIcon aria-hidden />
          {handlers.onViewJob ? "Re-tailor for this job" : "Tailor to job"}
        </DropdownMenuItem>
        {handlers.onViewJob ? (
          <DropdownMenuItem onClick={handlers.onViewJob}>
            <FileTextIcon aria-hidden />
            View job and match
          </DropdownMenuItem>
        ) : null}
        {handlers.onOpenBase ? (
          <DropdownMenuItem onClick={handlers.onOpenBase}>
            <FileSymlinkIcon aria-hidden />
            Open base resume
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={handlers.onDelete}>
          <Trash2Icon aria-hidden />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The title as an input: Enter or leaving the field saves, Esc cancels. */
function InlineRename({ id, title, onDone }: { id: string; title: string; onDone: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const done = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  const finish = () => {
    done.current = true;
    onDone();
  };

  const save = () => {
    if (done.current || pending) return;
    const next = value.trim();
    if (next === title) return finish();
    startTransition(async () => {
      const result = await renameResume(id, next);
      if (result.ok) {
        toast.success("Resume renamed");
        finish();
      } else {
        setError(result.error ?? "Couldn't rename. Please try again.");
        inputRef.current?.focus();
      }
    });
  };

  const errorId = `rename-error-${id}`;
  return (
    <form
      className="relative z-10 flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor={`rename-${id}`} className="sr-only">
        Resume title
      </label>
      <Input
        ref={inputRef}
        id={`rename-${id}`}
        value={value}
        maxLength={200}
        disabled={pending}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => {
          setValue(e.target.value);
          setError(null);
        }}
        onBlur={() => {
          if (!error) save();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            finish();
          }
        }}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Page 1 of the resume (the card's trimmed copy), in the app font. Decorative: the title names the card. */
function Thumb({ item, className }: { item: DashboardItem; className?: string }) {
  if (!item.card) {
    return (
      <div
        aria-hidden
        className={cn("flex aspect-[794/1123] items-center justify-center rounded-md bg-muted text-muted-foreground", className)}
      >
        <FileTextIcon className="size-6" />
      </div>
    );
  }
  return (
    <div aria-hidden inert className={className}>
      <ScaledPage pageClassName="rounded-md bg-card shadow-sm ring-1 ring-foreground/10" cropHeight={1123}>
        <ResumeTemplate resume={item.card.thumb} embedded />
      </ScaledPage>
    </div>
  );
}

/** "Tailored for Example Tech" (the role without a company) and the job match, from the copy's metadata. */
function TailoredChips({ item }: { item: DashboardItem }) {
  const t = item.tailored;
  if (!t) return null;
  return (
    <>
      <li
        className="inline-flex max-w-full items-start gap-1 rounded-xl border border-ring px-2 py-0.5 font-semibold"
        title={jobLine(t.job)}
      >
        <TargetIcon className="mt-0.5 size-3 shrink-0" aria-hidden />
        <span className="min-w-0 [overflow-wrap:anywhere]">Tailored for {tailoredForLabel(t.job)}</span>
      </li>
      {t.matchAfter !== null ? (
        <li className="rounded-full border px-2 py-0.5 font-medium tabular-nums">
          Job match {t.matchAfter}
          {t.matchBefore !== null && t.matchAfter > t.matchBefore ? <span className="text-muted-foreground"> (up from {t.matchBefore})</span> : null}
        </li>
      ) : null}
    </>
  );
}

/** "From <base>" (a link above the card's own) and "Base updated since tailoring". */
function TailoredBase({ item }: { item: DashboardItem }) {
  const t = item.tailored;
  if (!t) return null;
  return (
    <div className="relative z-10 flex flex-col gap-1 text-xs text-muted-foreground">
      {t.base ? (
        <span>
          From{" "}
          <Link href={`/resume/${t.base.id}`} className="font-medium text-foreground underline underline-offset-2 hover:text-primary">
            {t.base.title}
          </Link>
        </span>
      ) : null}
      {t.baseUpdated ? (
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <InfoIcon className="size-3 shrink-0" aria-hidden />
          Base updated since tailoring
        </span>
      ) : null}
    </div>
  );
}

function Chips({ item }: { item: DashboardItem }) {
  const card = item.card;
  if (!card) return <p className="text-xs text-muted-foreground">Open it to see its score.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5 text-xs" aria-label="Details">
      <TailoredChips item={item} />
      <li className="rounded-full border bg-accent/50 px-2 py-0.5 font-medium text-accent-foreground">
        {getTemplateSpec(card.templateId).label}
      </li>
      {item.pages !== null ? <li className="rounded-full border px-2 py-0.5 font-medium">{pagesLabel(item.pages)}</li> : null}
      {card.placeholders > 0 ? (
        <li className="inline-flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 font-semibold text-highlight-foreground">
          <CircleAlertIcon className="size-3" aria-hidden />
          {placeholdersLabel(card.placeholders)}
        </li>
      ) : null}
    </ul>
  );
}

function Updated({ item }: { item: DashboardItem }) {
  return (
    <time dateTime={item.updatedAt} title={item.updatedTitle}>
      Updated {item.updatedLabel}
    </time>
  );
}

/** The whole card opens the resume (the link's ::after covers it); the buttons sit above it. */
function TitleLink({ item, className, children }: { item: DashboardItem; className?: string; children: ReactNode }) {
  return (
    <Link
      href={`/resume/${item.id}`}
      className={cn("rounded-sm after:absolute after:inset-0 after:rounded-xl hover:text-primary", className)}
    >
      {children}
    </Link>
  );
}

/** The one score students see: the ATS score, as in the editor (strength stays internal). */
function ScoreText({ item }: { item: DashboardItem }) {
  return item.atsScore !== null ? (
    <span className="sr-only">
      ATS score {item.atsScore} out of 100, {ATS_BAND_LABEL[atsBand(item.atsScore)]}.
    </span>
  ) : null;
}

export function ResumeCard({ item, latest, index }: { item: DashboardItem; latest?: boolean; index: number }) {
  const { busy, renaming, setRenaming, menu, dialogs } = useCardActions(item);
  return (
    <article
      aria-busy={busy || undefined}
      className={cn(
        SURFACE,
        "group relative grid h-full animate-rise grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-3 p-4 transition-[transform,box-shadow,opacity] duration-150 [grid-template-areas:'thumb_info'_'actions_actions'] hover:-translate-y-0.5 hover:shadow-md sm:grid-cols-[7rem_minmax(0,1fr)] sm:grid-rows-[1fr_auto] sm:[grid-template-areas:'thumb_info'_'thumb_actions']",
        latest && "border-ring ring-4 ring-ring/15",
        busy && "opacity-60",
      )}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      {/* Thumbnail with the ATS score ring over its corner and the band under it. */}
      <div className="relative self-start pb-4 [grid-area:thumb]">
        <Thumb item={item} />
        {item.atsScore !== null ? (
          <span aria-hidden className="absolute -right-3 bottom-0 flex flex-col items-center">
            <span className="rounded-full bg-card p-0.5 shadow-sm">
              <ProgressRing value={item.atsScore} size={48} stroke={4.5} band={atsBand(item.atsScore)}>
                <span className="flex flex-col items-center leading-none">
                  <span className="text-[0.5rem] font-semibold text-muted-foreground">ATS</span>
                  <span className="font-heading text-sm font-bold tabular-nums">{item.atsScore}</span>
                </span>
              </ProgressRing>
            </span>
            <span
              className={cn(
                "-mt-1.5 rounded-full px-1.5 py-px text-[0.65rem] font-semibold whitespace-nowrap shadow-xs",
                BAND_BADGE[atsBand(item.atsScore)],
              )}
            >
              {ATS_BAND_LABEL[atsBand(item.atsScore)]}
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-col gap-2 [grid-area:info]">
        {latest ? <p className="text-xs font-semibold text-primary">Last edited</p> : null}
        {renaming ? (
          <InlineRename id={item.id} title={item.title} onDone={() => setRenaming(false)} />
        ) : (
          <h3 className="font-heading text-[0.95rem] leading-snug font-semibold">
            <TitleLink item={item} className="line-clamp-2 break-words">
              {item.title}
            </TitleLink>
          </h3>
        )}
        <ScoreText item={item} />
        <p className="text-xs text-muted-foreground">
          <Updated item={item} />
        </p>
        <Chips item={item} />
        <TailoredBase item={item} />
      </div>

      <div className="relative z-10 flex items-end gap-2 [grid-area:actions] *:[a]:flex-1 sm:*:[a]:flex-none">
        <Link
          href={`/resume/${item.id}`}
          className={cn(buttonVariants({ size: "sm" }), TINTED_PRIMARY)}
          aria-label={`Edit ${item.title}`}
        >
          <FilePenLineIcon data-icon="inline-start" aria-hidden />
          Edit
        </Link>
        <Link
          href={editorHref(item.id, { view: "analysis" })}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "bg-card")}
          aria-label={`Improve ${item.title}`}
        >
          <SparklesIcon data-icon="inline-start" aria-hidden />
          Improve
        </Link>
        <CardMenu title={item.title} busy={busy} handlers={menu} />
      </div>
      {dialogs}
    </article>
  );
}

export function ResumeRow({ item, latest }: { item: DashboardItem; latest?: boolean }) {
  const { busy, renaming, setRenaming, menu, dialogs } = useCardActions(item);
  const card = item.card;
  return (
    <div
      aria-busy={busy || undefined}
      className={cn(
        "group relative flex items-center gap-3 px-3 py-3 transition-colors hover:bg-muted/50 sm:gap-4 sm:px-4",
        latest && "bg-accent/30",
        busy && "opacity-60",
      )}
    >
      <Thumb item={item} className="w-10 shrink-0 sm:w-12" />
      <div className="min-w-0 flex-1">
        {renaming ? (
          <InlineRename id={item.id} title={item.title} onDone={() => setRenaming(false)} />
        ) : (
          <h3 className="truncate text-base font-medium">
            <TitleLink item={item}>{item.title}</TitleLink>
          </h3>
        )}
        <ScoreText item={item} />
        <p className="truncate text-xs text-muted-foreground">
          {card ? `${getTemplateSpec(card.templateId).label} · ` : ""}
          {item.pages !== null ? `${pagesLabel(item.pages)} · ` : ""}
          <Updated item={item} />
        </p>
        {item.tailored ? (
          <ul className="mt-1 flex flex-wrap gap-1.5 text-xs" aria-label="Tailoring">
            <TailoredChips item={item} />
          </ul>
        ) : null}
        {card && card.placeholders > 0 ? (
          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-highlight px-2 py-0.5 text-xs font-semibold text-highlight-foreground">
            <CircleAlertIcon className="size-3" aria-hidden />
            {placeholdersLabel(card.placeholders)}
          </span>
        ) : null}
      </div>
      {item.atsScore !== null ? (
        <span aria-hidden className="flex items-center gap-2">
          <ProgressRing value={item.atsScore} size={36} stroke={4} band={atsBand(item.atsScore)}>
            <span className="text-xs font-bold tabular-nums">{item.atsScore}</span>
          </ProgressRing>
          <span className={cn("hidden rounded-full px-2 py-0.5 text-xs font-semibold sm:inline", BAND_BADGE[atsBand(item.atsScore)])}>
            ATS {ATS_BAND_LABEL[atsBand(item.atsScore)]}
          </span>
        </span>
      ) : null}
      <div className="relative z-10 flex items-center gap-2">
        <Link
          href={`/resume/${item.id}`}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "hidden bg-card md:inline-flex")}
          aria-label={`Edit ${item.title}`}
        >
          <FilePenLineIcon data-icon="inline-start" aria-hidden />
          Edit
        </Link>
        <CardMenu title={item.title} busy={busy} handlers={menu} />
      </div>
      {dialogs}
    </div>
  );
}
