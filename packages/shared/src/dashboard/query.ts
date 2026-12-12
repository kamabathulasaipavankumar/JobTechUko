/**
 * The dashboard's list options, from the URL (?q=&sort=&filter=&kind=&limit=).
 * Anything unknown falls back to the default, so a hand-edited URL never errors.
 */
export const DASHBOARD_SORTS = ["updated", "name"] as const;
export type DashboardSort = (typeof DASHBOARD_SORTS)[number];

export const DASHBOARD_FILTERS = ["all", "recent", "strong", "needs_work"] as const;
export type DashboardFilter = (typeof DASHBOARD_FILTERS)[number];

export const DASHBOARD_FILTER_LABEL: Readonly<Record<DashboardFilter, string>> = Object.freeze({
  all: "All",
  recent: "Recent",
  strong: "Strong",
  needs_work: "Needs work",
});

/** Base resumes, tailored copies (Step 2.5), or both. */
export const DASHBOARD_KINDS = ["all", "base", "tailored"] as const;
export type DashboardKind = (typeof DASHBOARD_KINDS)[number];

export const DASHBOARD_KIND_LABEL: Readonly<Record<DashboardKind, string>> = Object.freeze({
  all: "All",
  base: "Base",
  tailored: "Tailored",
});

/** "Recent" = changed in the last 7 days. */
export const RECENT_DAYS = 7;
/** Cards per "page"; "Show more" adds this many. The 50-resume cap bounds the rest. */
export const DASHBOARD_PAGE_SIZE = 12;
export const DASHBOARD_LIMIT_MAX = 60; // ≥ the 50-resume cap
export const DASHBOARD_QUERY_MAX = 100;

export type DashboardQuery = { q: string; sort: DashboardSort; filter: DashboardFilter; kind: DashboardKind; limit: number };

type Params = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parseDashboardQuery(params: Params): DashboardQuery {
  // Control characters out, whitespace collapsed, length capped.
  const q = (one(params.q) ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, DASHBOARD_QUERY_MAX);
  const sort = DASHBOARD_SORTS.find((s) => s === one(params.sort)) ?? "updated";
  const filter = DASHBOARD_FILTERS.find((f) => f === one(params.filter)) ?? "all";
  const kind = DASHBOARD_KINDS.find((k) => k === one(params.kind)) ?? "all";
  const rawLimit = Number(one(params.limit));
  const limit = Number.isInteger(rawLimit)
    ? Math.min(DASHBOARD_LIMIT_MAX, Math.max(DASHBOARD_PAGE_SIZE, Math.ceil(rawLimit / DASHBOARD_PAGE_SIZE) * DASHBOARD_PAGE_SIZE))
    : DASHBOARD_PAGE_SIZE;
  return { q, sort, filter, kind, limit };
}

/** The URL search string for these options; defaults are left out. */
export function dashboardSearch(query: Partial<DashboardQuery>): string {
  const parts: string[] = [];
  const set = (k: string, v: string) => parts.push(`${k}=${encodeURIComponent(v)}`);
  if (query.q) set("q", query.q);
  if (query.sort && query.sort !== "updated") set("sort", query.sort);
  if (query.filter && query.filter !== "all") set("filter", query.filter);
  if (query.kind && query.kind !== "all") set("kind", query.kind);
  if (query.limit && query.limit !== DASHBOARD_PAGE_SIZE) set("limit", String(query.limit));
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}

/**
 * A title search for Postgres ILIKE: `%`, `_` and `\` match themselves (escaped
 * with `\`, ILIKE's default escape), wrapped in `%…%`.
 */
export function ilikeContains(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
