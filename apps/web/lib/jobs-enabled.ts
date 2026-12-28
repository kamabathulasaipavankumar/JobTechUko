import "server-only";

export function jobsEnabled() {
  return process.env.JOBS_ENABLED === "true" ||
    (process.env.JOBS_ENABLED === undefined && process.env.NODE_ENV === "development" && !process.env.VERCEL);
}
