"use client";

import type { Resume } from "@jobtechuko/shared";
import { CheckIcon, ChevronDownIcon, CircleAlertIcon } from "lucide-react";
import { useId } from "react";
import { cn } from "@/lib/utils";
import { EDITOR_SECTIONS, type EditorSectionKey } from "./sections";

function StatusBadge({ value }: { value: number | boolean }) {
  if (value === true) {
    return (
      <span className="ml-auto inline-flex size-5 items-center justify-center rounded-full bg-success text-success-foreground">
        <CheckIcon className="size-3.5" aria-hidden />
        <span className="sr-only">(complete)</span>
      </span>
    );
  }
  if (typeof value === "number" && value > 0) {
    return (
      <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">
        {value}
        <span className="sr-only"> {value === 1 ? "entry" : "entries"}</span>
      </span>
    );
  }
  return null;
}

function optionLabel(label: string, value: number | boolean, hasErrors: boolean) {
  if (hasErrors) return `${label} (needs fixing)`;
  if (value === true) return `${label} ✓`;
  if (typeof value === "number" && value > 0) return `${label} (${value})`;
  return label;
}

/**
 * Inside the Edit panel: a native select (best on phones, compact beside the
 * preview) below 2xl; a list of links at 2xl, where there is room for a column.
 */
export function SectionNav({
  resume,
  active,
  invalid,
  onSelect,
}: {
  resume: Resume;
  active: EditorSectionKey;
  invalid: ReadonlySet<EditorSectionKey>;
  onSelect: (key: EditorSectionKey) => void;
}) {
  const selectId = useId();

  return (
    <>
      {/* Below 2xl */}
      <div className="flex flex-col gap-2 2xl:hidden">
        <label htmlFor={selectId} className="text-sm font-medium">
          Section
        </label>
        <div className="relative">
          <select
            id={selectId}
            value={active}
            onChange={(e) => onSelect(e.target.value as EditorSectionKey)}
            className="h-11 w-full cursor-pointer appearance-none rounded-lg border border-input bg-card pr-10 pl-3 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
          >
            {EDITOR_SECTIONS.map((s) => (
              <option key={s.key} value={s.key}>
                {optionLabel(s.label, s.status(resume), invalid.has(s.key))}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      </div>

      {/* 2xl */}
      <nav aria-label="Resume sections" className="hidden 2xl:block">
        <ul className="flex flex-col gap-1">
          {EDITOR_SECTIONS.map((s) => {
            const Icon = s.icon;
            const isActive = s.key === active;
            return (
              <li key={s.key}>
                <a
                  href={s.key === "personal" ? "?" : `?section=${s.key}`}
                  aria-current={isActive ? "true" : undefined}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // allow new tab
                    e.preventDefault();
                    onSelect(s.key);
                  }}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{s.label}</span>
                  {invalid.has(s.key) ? (
                    <span className="ml-auto inline-flex items-center text-destructive">
                      <CircleAlertIcon className="size-4" aria-hidden />
                      <span className="sr-only">(needs fixing)</span>
                    </span>
                  ) : (
                    <StatusBadge value={s.status(resume)} />
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
