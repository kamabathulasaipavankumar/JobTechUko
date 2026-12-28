import { z } from "zod";

export const trackerStatus = z.enum(["saved", "applied", "interview", "offer", "rejected", "withdrawn"]);
export const trackerSource = z.enum(["linkedin", "naukri", "indeed", "hiringcafe", "company", "other"]);
export const trackerMode = z.enum(["onsite", "hybrid", "remote"]);
export type TrackerStatus = z.infer<typeof trackerStatus>;
export type TrackerSource = z.infer<typeof trackerSource>;

// Both server and browser provide URL. Shared intentionally has no DOM library.
type Posting = { hostname: string; protocol: string; href: string; username: string; password: string };
declare const URL: new (raw: string) => Posting;
export function postingUrl(raw: string): Posting | null {
  if (raw.length > 2048 || !/^https?:\/\/[^\s/?#@]+(?:[/?#]\S*)?$/i.test(raw) || /[\p{Cc}\\]/u.test(raw)) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname;
    // Require a public-looking DNS name. No IP literals, local names or DNS requests.
    if (url.username || url.password || host.length > 253 || !/\.[a-z]{2,}$/i.test(host) ||
        /\.(localhost|local|internal|lan|home)$/i.test(host) ||
        host.split(".").some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))) return null;
    return url;
  } catch {
    return null;
  }
}

export function postingSource(raw: string): TrackerSource {
  const host = postingUrl(raw.trim())?.hostname ?? "";
  const domains = { linkedin: "linkedin.com", naukri: "naukri.com", indeed: "indeed.com", hiringcafe: "hiring.cafe" };
  for (const [key, domain] of Object.entries(domains)) {
    if (host === domain || host.endsWith("." + domain)) return key as TrackerSource;
  }
  return "other";
}

export function trackerToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(now);
}

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(v => typeof v === "string" ? v.trim() || null : v ?? null, schema.nullable());
const text = (max: number) => z.string().trim().min(1).max(max);
export const jobInput = z.strictObject({
  role: text(200), company: text(150), location: optional(text(150)),
  url: optional(text(2048).refine(v => !!postingUrl(v), "Enter a public HTTP or HTTPS posting link without credentials.")),
  source: trackerSource.default("other"), work_mode: optional(trackerMode),
  description: optional(text(15000)), notes: optional(text(4000)),
  status: trackerStatus.default("saved"), applied_on: optional(z.iso.date()), follow_up_on: optional(z.iso.date()),
});
export const trackedJobSchema = jobInput.refine(row => row.status !== "applied" || !!row.applied_on,
  { path: ["applied_on"], message: "An applied job needs an application date." });
export const trackerKey = z.strictObject({ id: z.uuid(), revision: z.number().int().positive() });
export function withAppliedDate<T extends { status: TrackerStatus; applied_on: string | null }>(row: T, now = new Date()) {
  return row.status === "applied" && !row.applied_on ? { ...row, applied_on: trackerToday(now) } : row;
}
