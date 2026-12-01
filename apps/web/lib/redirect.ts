/**
 * Returns `next` only if it is a same-origin relative path, else `fallback`.
 * Blocks open redirects such as "//evil.com" or "/\evil.com".
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
