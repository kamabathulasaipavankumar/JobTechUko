"use client";

import { ChevronDownIcon, CopyIcon, FileUpIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useTransition, type ReactElement } from "react";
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
 * "Create blank" (a server action that redirects to the editor), "Import a PDF
 * or DOCX", and "Duplicate an existing resume" (the most recent ones).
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
      <DropdownMenuItem onClick={() => run(createResume)}>
        <PlusIcon aria-hidden />
        Create blank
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

/** The empty state's one big button: creates a blank resume and opens it. */
export function CreateFirstResume() {
  const { pending, ready, run } = useNewResume();
  return (
    <Button size="lg" className="w-full sm:w-auto" disabled={pending || !ready} onClick={() => run(createResume)} data-tour="new-resume">
      <PlusIcon data-icon="inline-start" aria-hidden />
      {pending ? "Creating…" : "Create your first resume"}
    </Button>
  );
}
