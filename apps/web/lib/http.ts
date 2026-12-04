/**
 * Browsers: only our own pages may call our API routes with the user's
 * cookies (cookies are SameSite=Lax too). Native apps send no Origin and no
 * Sec-Fetch-Site, so they pass; they authenticate like any other client.
 */
export function isSameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}
