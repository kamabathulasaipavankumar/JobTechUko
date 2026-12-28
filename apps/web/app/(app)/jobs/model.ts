import { trackerStatus, type Tables, type TrackerStatus } from "@jobtechuko/shared";

export type Job = Tables<"tracked_jobs">;
export type Row = Pick<Job, "id" | "revision" | "company" | "role" | "location" | "work_mode" |
  "url" | "status" | "applied_on" | "follow_up_on" | "updated_at"> & {
  copy_id?: string | null;
  copy?: { title: string; email: string | null; letter: string | null } | null;
};
export type Base = Pick<Tables<"resumes">, "id" | "title">;
export type Filter = TrackerStatus | "all";
export const keyOf = ({ id, revision }: Row) => ({ id, revision });
export const label = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
export const control = "min-h-11 min-w-0 rounded-lg border border-input bg-card px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring";
export function dateLabel(value: string, time = false) {
  return new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata", dateStyle: "medium", ...(time && { timeStyle: "short" }),
  });
}

export function visibleJobs(rows: Row[], search: string, filter: Filter) {
  const term = search.trim().toLowerCase();
  const matches = rows.filter(row => [row.company, row.role, row.location].some(v => v?.toLowerCase().includes(term)));
  const counts = { all: matches.length, ...Object.fromEntries(trackerStatus.options.map(s =>
    [s, matches.filter(row => row.status === s).length])) } as Record<Filter, number>;
  return { counts, rows: matches.filter(row => filter === "all" || row.status === filter)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id)) };
}
