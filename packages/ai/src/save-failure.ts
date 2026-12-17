export class ConcurrentDraftWrite extends Error {}

/** Fail closed. Only a server/transport failure can restore a generated result's quota. */
export function isServerSaveFailure(failure: unknown): boolean {
  if (failure instanceof ConcurrentDraftWrite) return true;
  if (!failure || typeof failure !== "object") return false;
  const response = failure as { status?: number; error?: unknown; cause?: unknown };
  const error = (response.error ?? failure) as { code?: string; message?: string; status?: number };
  const status = response.status ?? error.status;
  const code = error.code ?? "";
  if (status !== undefined && status >= 400 && status < 500) return false;
  if (/^(22|23|PGRST116)/.test(code) || /(?:resume|job) limit/i.test(error.message ?? "")) return false;
  if (status !== undefined && status >= 500 && status < 600) return true;
  // PostgREST uses status zero for a failed fetch. Thrown fetch errors may wrap a socket error.
  return (status === 0 && !!response.error)
    || /^(08...|40...|53...|57...|58...|XX...|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN)$/.test(code)
    || (failure instanceof TypeError && /fetch failed|failed to fetch|network error/i.test(failure.message))
    || (failure instanceof Error && failure.name === "TimeoutError")
    || (failure instanceof Error && response.cause instanceof Error && response.cause !== failure
      && /^(ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN)$/.test((response.cause as NodeJS.ErrnoException).code ?? ""));
}
