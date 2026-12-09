const PLACEHOLDER_ORIGIN = "https://jobtechuko.invalid";

/**
 * Returns `next` only if it is a same-origin relative path, else `fallback`.
 *
 * Browsers and the WHATWG URL parser silently strip tab/CR/LF, so a value
 * like "/\t/evil.com" becomes "//evil.com" (another origin). We therefore
 * reject control characters and backslashes outright, then resolve the path
 * against a fixed origin and require it to stay there, returning the
 * normalized path (pathname + search + hash).
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  if (/[\u0000-\u001f\u007f\\]/.test(next)) return fallback;

  let url: URL;
  try {
    url = new URL(next, PLACEHOLDER_ORIGIN);
  } catch {
    return fallback;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;

  const path = `${url.pathname}${url.search}${url.hash}`;
  // Belt and braces: the normalized result must still be a single-slash path.
  return path.startsWith("/") && !path.startsWith("//") ? path : fallback;
}
