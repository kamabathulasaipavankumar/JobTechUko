import "server-only";
import { tailoringReadiness, type Resume } from "@jobtechuko/shared";
import type { z } from "zod";
import { loadResumeForAnalysis } from "@/lib/ai/analysis-run";
import { routeConsent } from "@/lib/consent";
import { getApiUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/http";
import { jsonError } from "@/lib/ndjson";

/** A JD is at most 15,000 characters; anything far bigger isn't ours to read. */
const MAX_BODY_BYTES = 64 * 1024;

/**
 * The checks both Tailor routes make before any AI call or stream, in order:
 * same origin, signed in (401 JSON, never a redirect), a JSON body that
 * matches `schema` (422 with the field's own message, e.g. "too short to be a
 * job description"), the user's own saved resume (404/422), and something in
 * it to tailor (422). A refusal here costs nothing.
 */
export async function readTailorRequest<S extends z.ZodType<{ resumeId: string }>>(
  request: Request,
  schema: S,
): Promise<{ ok: true; userId: string; body: z.output<S>; resume: Resume } | { ok: false; response: Response }> {
  const refuse = (status: number, error: string, code?: string) => ({ ok: false as const, response: jsonError(status, error, code) });
  if (!isSameOrigin(request)) return refuse(403, "This request isn't allowed.");
  const user = await getApiUser();
  if (!user) return refuse(401, "Your session has ended. Please sign in again.");
  const denial = await routeConsent(user.id);
  if (denial) return { ok: false, response: denial };

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return refuse(413, "That's too much text. Paste only the job description.");
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return refuse(400, "This request couldn't be read. Please try again.");
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues.find((i) => ["description", "title", "company"].includes(String(i.path[0])));
    return refuse(422, issue?.message ?? "This request couldn't be read. Please try again.", "invalid_input");
  }

  const loaded = await loadResumeForAnalysis(user.id, parsed.data.resumeId);
  if (!loaded.ok) return refuse(loaded.status, loaded.error);
  const ready = tailoringReadiness(loaded.resume);
  if (!ready.ok) return refuse(422, ready.message, "nothing_to_tailor");
  return { ok: true, userId: user.id, body: parsed.data, resume: loaded.resume };
}
