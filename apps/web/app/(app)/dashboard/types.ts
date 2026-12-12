import type { ResumeCard } from "@jobtechuko/shared";
import type { TailoredInfo } from "@/lib/resumes";

/** One resume as the dashboard's client components get it (labels made on the server). */
export type DashboardItem = {
  id: string;
  title: string;
  updatedAt: string;
  /** "2 hours ago" (formatRelativeTime, at render time on the server). */
  updatedLabel: string;
  /** "9 Dec 2026, 4:16 pm" (India time), for the tooltip. */
  updatedTitle: string;
  /** The rule-based ATS score, the same one the editor shows (null for an old row until its card is rebuilt). */
  atsScore: number | null;
  /** Null only when the stored resume can't be read. */
  card: ResumeCard | null;
  pages: number | null;
  /** A tailored copy's job, base and match; null for a base resume. */
  tailored: TailoredInfo | null;
};

export type ResumeView = "grid" | "list";
