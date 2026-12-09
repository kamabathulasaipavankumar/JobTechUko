"use client";

import { dashboardSearch, parseDashboardQuery, DASHBOARD_QUERY_MAX } from "@jobtechuko/shared";
import { SearchIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 300;

/**
 * "Search resumes": the header's (from lg) and the dashboard toolbar's (below
 * lg). On the dashboard it filters as you type (?q=, debounced, keeping sort
 * and filter); anywhere else Enter opens the dashboard with the search. A
 * plain GET form, so it works before hydration too. Both boxes follow the URL.
 */
export function ResumeSearch({ className, inputClassName }: { className?: string; inputClassName?: string }) {
  const id = useId();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const onDashboard = pathname === "/dashboard";
  const urlQ = onDashboard ? (params.get("q") ?? "") : "";

  const [value, setValue] = useState(urlQ);
  // The last q this box put in the URL: when the URL changes to anything else
  // (the other box, "Clear search", back/forward), show that instead.
  const [pushed, setPushed] = useState(urlQ);
  const [seen, setSeen] = useState(urlQ);
  if (urlQ !== seen) {
    setSeen(urlQ);
    if (urlQ !== pushed) setValue(urlQ);
  }
  const [, startTransition] = useTransition();

  const go = (q: string, mode: "replace" | "push") => {
    const current = parseDashboardQuery(Object.fromEntries(params.entries()));
    // A new search starts from the first page.
    const href = `/dashboard${dashboardSearch(onDashboard ? { ...current, q, limit: undefined } : { q })}`;
    setPushed(q);
    startTransition(() => (mode === "replace" ? router.replace(href, { scroll: false }) : router.push(href)));
  };

  // Filter as you type, on the dashboard only.
  useEffect(() => {
    if (!onDashboard) return;
    const q = value.trim();
    if (q === urlQ.trim()) return;
    const timer = setTimeout(() => go(q, "replace"), DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` reads the latest params; re-run only on typing
  }, [value, onDashboard]);

  return (
    <form
      role="search"
      action="/dashboard"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        go(value.trim(), onDashboard ? "replace" : "push");
      }}
    >
      <label htmlFor={id} className="sr-only">
        Search resumes
      </label>
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        id={id}
        type="search"
        name="q"
        value={value}
        maxLength={DASHBOARD_QUERY_MAX}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search resumes…"
        autoComplete="off"
        className={cn("pl-9", inputClassName)}
      />
    </form>
  );
}
