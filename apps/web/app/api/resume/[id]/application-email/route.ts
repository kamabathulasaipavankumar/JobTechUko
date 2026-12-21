import { ApplicationEmailRequestSchema, type ApplicationEmailResponse } from "@jobtechuko/shared";
import { draftApplicationEmail, loadCopyForEmail } from "@/lib/application-email/run";
import { consentResponse, routeConsent } from "@/lib/consent";
import { getApiUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/http";

/**
 * POST /api/resume/:id/application-email: [Use free template] or [Draft with
 * AI] for a tailored copy (docs/application-email.md). A Route Handler, not a
 * Server Action: it answers with real HTTP statuses (409 while a draft for
 * this copy is already being made), sees the client disconnect (Cancel), and
 * the mobile app can call it too.
 *
 * Body: { mode: "ai" | "template", to?: string ("" = none), includePhone?: boolean }.
 * Refused before any AI call (nothing counted): cross-site (403), signed out
 * (401), an unreadable or invalid body (400/413/422), not the user's resume
 * (404), not a tailored copy or its job deleted (422). Then 200 with the
 * stored draft, or 409 / 403 / 499 (cancelled) / 500 with a plain message.
 * JSON, not streamed: the call is short and its refusal must be a status.
 */
export const maxDuration = 60;

const HEADERS = Object.freeze({ "Cache-Control": "private, no-store" });
/** `to` and two flags: anything bigger isn't ours to read. */
const MAX_BODY_BYTES = 4 * 1024;

function answer(status: number, body: ApplicationEmailResponse) {
  return Response.json(body, { status, headers: HEADERS });
}

export async function POST(request: Request, ctx: RouteContext<"/api/resume/[id]/application-email">) {
  if (!isSameOrigin(request)) return answer(403, { ok: false, error: "This request isn't allowed." });
  const user = await getApiUser();
  if (!user) return answer(401, { ok: false, error: "Your session has ended. Please sign in again." });
  const denial = await routeConsent(user.id);
  if (denial) return denial;

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return answer(413, { ok: false, error: "This request couldn't be read. Please try again." });
  }
  let json: unknown;
  try {
    // The header can be missing or wrong: the body itself is measured too.
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return answer(413, { ok: false, error: "This request couldn't be read. Please try again." });
    json = JSON.parse(text);
  } catch {
    return answer(400, { ok: false, error: "This request couldn't be read. Please try again." });
  }
  const parsed = ApplicationEmailRequestSchema.safeParse(json);
  if (!parsed.success) {
    const badTo = parsed.error.issues.some((i) => i.path[0] === "to");
    return answer(422, {
      ok: false,
      error: badTo ? "Check the email address in “To”." : "This request couldn't be read. Please try again.",
      code: "invalid_input",
    });
  }

  const { id } = await ctx.params;
  const loaded = await loadCopyForEmail(user.id, id);
  if (!loaded.ok) return answer(loaded.status, { ok: false, error: loaded.error, ...(loaded.code ? { code: loaded.code } : {}) });

  const result = await draftApplicationEmail({
    userId: user.id,
    id: loaded.id,
    resume: loaded.resume,
    job: loaded.job,
    previous: loaded.previous,
    request: parsed.data,
    signal: request.signal,
  });
  if (!result.ok && result.code === "quota:consent_required") return consentResponse(result.code);
  return result.ok
    ? answer(200, { ok: true, draft: result.draft })
    : answer(result.status, { ok: false, error: result.error, code: result.code });
}
