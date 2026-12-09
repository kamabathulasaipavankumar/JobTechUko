import { IST_TIME_ZONE } from "../usage";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST_TIME_ZONE, day: "numeric", month: "short", year: "numeric" });
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: IST_TIME_ZONE });

/**
 * "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", then
 * the date ("12 Nov 2026") after 30 days. "Yesterday" means the previous India
 * calendar day. Pass `now` from the server render so it doesn't change on hydration.
 */
export function formatRelativeTime(iso: string, now: Date): string {
  const then = new Date(iso);
  const diff = now.getTime() - then.getTime();
  if (Number.isNaN(diff)) return "";
  if (diff < MINUTE) return "just now"; // also a clock slightly ahead
  if (diff < HOUR) {
    const m = Math.floor(diff / MINUTE);
    return m === 1 ? "1 minute ago" : `${m} minutes ago`;
  }
  const days = calendarDaysBetween(then, now);
  if (days === 0) {
    const h = Math.floor(diff / HOUR);
    return h === 1 ? "1 hour ago" : `${h} hours ago`;
  }
  if (days === 1) return "yesterday";
  if (diff < 30 * DAY) return `${days} days ago`;
  return dateFormat.format(then);
}

/** Whole India calendar days from `a` to `b`. */
function calendarDaysBetween(a: Date, b: Date): number {
  const ms = (d: Date) => Date.parse(`${dayKey.format(d)}T00:00:00Z`);
  return Math.round((ms(b) - ms(a)) / DAY);
}
