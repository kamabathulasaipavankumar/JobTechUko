"use client";

import {
  DASHBOARD_FILTERS,
  DASHBOARD_FILTER_LABEL,
  DASHBOARD_PAGE_SIZE,
  dashboardSearch,
  type DashboardQuery,
} from "@jobtechuko/shared";
import { LayoutGridIcon, ListIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useRef, useSyncExternalStore, useTransition } from "react";
import { ResumeSearch } from "@/components/layout/resume-search";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CreateCard, type DuplicateSource } from "./new-resume-button";
import { PendingDeletesProvider, usePendingDeletes } from "./pending-deletes";
import { ResumeCard, ResumeRow, SURFACE } from "./resume-card";
import type { DashboardItem, ResumeView } from "./types";

/* Grid or list, remembered in this browser (grid on the server and before hydration). */
const VIEW_KEY = "jobtechuko:dashboard-view:v1";
const viewListeners = new Set<() => void>();
function readView(): ResumeView {
  try {
    return window.localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}
function writeView(view: ResumeView) {
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Storage blocked: the choice lasts until reload.
  }
  memoryView = view;
  viewListeners.forEach((l) => l());
}
let memoryView: ResumeView | null = null;
function useResumeView(): [ResumeView, (view: ResumeView) => void] {
  const view = useSyncExternalStore(
    (onChange) => {
      viewListeners.add(onChange);
      window.addEventListener("storage", onChange);
      return () => {
        viewListeners.delete(onChange);
        window.removeEventListener("storage", onChange);
      };
    },
    () => memoryView ?? readView(),
    () => "grid" as const,
  );
  return [view, writeView];
}

type Props = {
  items: DashboardItem[];
  query: DashboardQuery;
  total: number;
  hasMore: boolean;
  /** The most recently changed resume, marked "Last edited" (default order, no search or filter). */
  latestId: string | null;
  duplicateSources: readonly DuplicateSource[];
};

export function ResumeSection(props: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // After a delete the card (and its menu) is gone: put focus on the heading.
  const onRemoved = useCallback(() => headingRef.current?.focus(), []);
  return (
    <PendingDeletesProvider onRemoved={onRemoved}>
      <Section {...props} headingRef={headingRef} />
    </PendingDeletesProvider>
  );
}

function Section({
  items,
  query,
  total,
  hasMore,
  latestId,
  duplicateSources,
  headingRef,
}: Props & { headingRef: React.RefObject<HTMLHeadingElement | null> }) {
  const router = useRouter();
  const [navigating, startTransition] = useTransition();
  const [view, setView] = useResumeView();
  const { hidden } = usePendingDeletes();
  const shown = items.filter((i) => !hidden.has(i.id));
  const filtered = query.q !== "" || query.filter !== "all" || query.kind !== "all";

  const href = (patch: Partial<DashboardQuery>) => `/dashboard${dashboardSearch({ ...query, limit: undefined, ...patch })}`;

  return (
    <section id="resumes" aria-labelledby="resumes-heading" className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <h2
          ref={headingRef}
          id="resumes-heading"
          tabIndex={-1}
          className="flex items-center gap-2 font-heading text-lg font-semibold outline-none sm:text-xl"
        >
          Your resumes
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
            <span className="sr-only">(</span>
            {total}
            <span className="sr-only"> in total)</span>
          </span>
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show" className="flex max-w-full overflow-x-auto rounded-lg border bg-muted/70 p-1">
            {DASHBOARD_FILTERS.map((f) => (
              <Link
                key={f}
                href={href({ filter: f })}
                scroll={false}
                aria-current={query.filter === f ? "true" : undefined}
                className={cn(
                  "inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 sm:min-h-9",
                  query.filter === f ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {DASHBOARD_FILTER_LABEL[f]}
              </Link>
            ))}
          </div>
          <Suspense fallback={null}>
            <ResumeSearch className="min-w-0 flex-1 basis-40 lg:hidden" />
          </Suspense>
          <label className="flex items-center">
            <span className="sr-only">Type</span>
            <select
              value={query.kind}
              onChange={(e) =>
                startTransition(() => router.replace(href({ kind: e.target.value as DashboardQuery["kind"] }), { scroll: false }))
              }
              className="h-11 rounded-lg border border-input bg-card px-3 text-base shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background focus-visible:outline-none sm:h-9 sm:text-sm"
            >
              <option value="all">All resumes</option>
              <option value="base">Base resumes</option>
              <option value="tailored">Tailored copies</option>
            </select>
          </label>
          <label className="flex items-center">
            <span className="sr-only">Sort by</span>
            <select
              value={query.sort}
              onChange={(e) =>
                startTransition(() => router.replace(href({ sort: e.target.value as DashboardQuery["sort"] }), { scroll: false }))
              }
              className="h-11 rounded-lg border border-input bg-card px-3 text-base shadow-xs focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background focus-visible:outline-none sm:h-9 sm:text-sm"
            >
              <option value="updated">Last updated</option>
              <option value="name">Name</option>
            </select>
          </label>
          <div className="flex rounded-lg border bg-muted/70 p-1" role="group" aria-label="Layout">
            {(
              [
                ["grid", LayoutGridIcon, "Grid view"],
                ["list", ListIcon, "List view"],
              ] as const
            ).map(([v, Icon, label]) => (
              <button
                key={v}
                type="button"
                aria-label={label}
                aria-pressed={view === v}
                onClick={() => setView(v)}
                className={cn(
                  "inline-flex size-11 cursor-pointer items-center justify-center rounded-md sm:size-9",
                  view === v ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </button>
            ))}
          </div>
        </div>
      </div>

      <div aria-busy={navigating || undefined} className={cn("transition-opacity", navigating && "opacity-60")}>
        {shown.length === 0 && filtered ? (
          <div className={cn(SURFACE, "flex flex-col items-center gap-3 border-dashed px-6 py-12 text-center")}>
            <SearchXIcon className="size-8 text-muted-foreground" aria-hidden />
            <p className="font-heading font-semibold">
              {query.q
                ? `No resumes match “${query.q}”`
                : query.filter !== "all"
                  ? `No ${DASHBOARD_FILTER_LABEL[query.filter].toLowerCase()} ${query.kind === "tailored" ? "tailored copies" : "resumes"} yet`
                  : query.kind === "tailored"
                    ? "No tailored copies yet"
                    : "No base resumes yet"}
            </p>
            <Link href="/dashboard" scroll={false} className={buttonVariants({ variant: "outline" })}>
              Show all resumes
            </Link>
          </div>
        ) : view === "grid" ? (
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((item, i) => (
              <li key={item.id}>
                <ResumeCard item={item} latest={item.id === latestId} index={i} />
              </li>
            ))}
            {filtered ? null : (
              <li>
                <CreateCard sources={duplicateSources} style={{ animationDelay: `${Math.min(shown.length, 8) * 40}ms` }} />
              </li>
            )}
          </ul>
        ) : (
          <ul className={cn(SURFACE, "divide-y overflow-hidden")}>
            {shown.map((item) => (
              <li key={item.id}>
                <ResumeRow item={item} latest={item.id === latestId} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {hasMore ? (
        <Link
          href={`/dashboard${dashboardSearch({ ...query, limit: query.limit + DASHBOARD_PAGE_SIZE })}`}
          scroll={false}
          className={cn(buttonVariants({ variant: "outline" }), "self-center bg-card")}
        >
          Show more
        </Link>
      ) : null}
    </section>
  );
}
