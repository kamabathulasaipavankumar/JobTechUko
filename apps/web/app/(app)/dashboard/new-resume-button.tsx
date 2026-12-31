"use client";

import { BriefcaseIcon, ChevronDownIcon, CopyIcon, FileUpIcon, GraduationCapIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useId, useTransition, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useHydrated } from "@/lib/use-hydrated";
import { cn } from "@/lib/utils";
import { createResume, duplicateResume } from "./actions";

export type DuplicateSource = { id: string; title: string };

/** At most this many resumes are offered under "Duplicate an existing resume". */
const DUPLICATE_SOURCES = 8;

/**
 * Two ways to start (a server action that redirects to the editor): a first
 * resume (education first) or "I have work experience" (experience first), then
 * "Import a PDF or DOCX" and "Duplicate an existing resume" (the most recent ones).
 */
function useNewResume() {
  const [pending, startTransition] = useTransition();
  // Disabled until hydrated: a click before React is ready would be lost (see useHydrated).
  const ready = useHydrated();
  const run = (action: () => Promise<{ ok: boolean; error?: string } | void>, success?: string) =>
    startTransition(async () => {
      const result = await action();
      if (result && !result.ok) toast.error(result.error ?? "Something went wrong. Please try again.");
      else if (success) toast.success(success);
    });
  return { pending, ready, run };
}

function Items({ sources, run }: { sources: readonly DuplicateSource[]; run: ReturnType<typeof useNewResume>["run"] }) {
  return (
    <>
      <DropdownMenuItem onClick={() => run(() => createResume(undefined, "first"))}>
        <GraduationCapIcon aria-hidden />
        First resume (student or fresher)
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => run(() => createResume(undefined, "experienced"))}>
        <BriefcaseIcon aria-hidden />
        I have work experience
      </DropdownMenuItem>
      <DropdownMenuItem render={<Link href="/resume/import" />}>
        <FileUpIcon aria-hidden />
        Import a PDF or DOCX
      </DropdownMenuItem>
      {sources.length > 0 ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <CopyIcon aria-hidden />
            Duplicate an existing resume
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="max-w-72">
            {sources.slice(0, DUPLICATE_SOURCES).map((s) => (
              <DropdownMenuItem key={s.id} onClick={() => run(() => duplicateResume(s.id), "Resume duplicated")}>
                <span className="truncate">{s.title}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : null}
    </>
  );
}

/** The screen's one solid primary button. */
export function NewResumeMenu({ sources, className }: { sources: readonly DuplicateSource[]; className?: string }) {
  const { pending, ready, run } = useNewResume();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending || !ready}
        render={<Button className={cn("shadow-sm", className)} data-tour="new-resume" />}
      >
        <PlusIcon data-icon="inline-start" aria-hidden />
        {pending ? "Creating…" : "New resume"}
        <ChevronDownIcon data-icon="inline-end" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <Items sources={sources} run={run} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The dashed "Create new resume" card at the end of the grid: the same choices. */
export function CreateCard({ sources, style }: { sources: readonly DuplicateSource[]; style?: React.CSSProperties }) {
  const { pending, ready, run } = useNewResume();
  const trigger: ReactElement = (
    <button
      type="button"
      disabled={pending || !ready}
      style={style}
      className="group flex h-full min-h-48 w-full animate-rise cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-ring/40 bg-card/60 p-6 text-center transition-[transform,background-color,border-color] duration-150 hover:-translate-y-0.5 hover:border-ring hover:bg-card focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-60"
    />
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger}>
        <span className="mb-1 inline-flex size-12 items-center justify-center rounded-full bg-linear-to-br from-brand-from to-brand-to text-brand-foreground shadow-md transition-transform group-hover:scale-105">
          <PlusIcon className="size-6" aria-hidden />
        </span>
        <span className="font-heading font-semibold">{pending ? "Creating…" : "Create new resume"}</span>
        <span className="text-sm text-muted-foreground">Start fresh or import an existing one</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="min-w-60">
        <Items sources={sources} run={run} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const STARTS = [
  { start: "first", icon: GraduationCapIcon, label: "First resume", description: "Student or fresher: education and projects first" },
  { start: "experienced", icon: BriefcaseIcon, label: "I have work experience", description: "Your experience first, with a summary at the top" },
] as const;

/**
 * The empty state's two ways to start: equal choices (neither is the screen's
 * primary action), each creating an empty resume in its layout and opening it.
 */
export function StartChoices() {
  const { pending, ready, run } = useNewResume();
  const id = useId();
  return (
    <div role="group" aria-label="Start a resume" data-tour="new-resume" className="grid w-full max-w-xl gap-3 sm:grid-cols-2">
      {STARTS.map(({ start, icon: Icon, label, description }) => (
        <button
          key={start}
          type="button"
          disabled={pending || !ready}
          data-start={start}
          // Named by the label alone; the description is read as a description.
          aria-labelledby={`${id}-${start}-label`}
          aria-describedby={`${id}-${start}`}
          onClick={() => run(() => createResume(undefined, start))}
          className="flex min-h-11 cursor-pointer flex-col items-start gap-1 rounded-xl border bg-card p-4 text-left shadow-xs transition-colors hover:border-primary hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-default disabled:opacity-60"
        >
          <span className="flex items-center gap-2 font-heading font-semibold">
            <Icon className="size-5 text-primary" aria-hidden />
            <span id={`${id}-${start}-label`}>{label}</span>
          </span>
          <span id={`${id}-${start}`} className="text-sm text-muted-foreground">{description}</span>
        </button>
      ))}
      {pending ? <p className="text-sm text-muted-foreground sm:col-span-2" role="status">Creating…</p> : null}
    </div>
  );
}
