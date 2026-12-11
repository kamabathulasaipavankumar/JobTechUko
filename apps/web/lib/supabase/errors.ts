/**
 * A Supabase/PostgREST error for logs: its code, message and hint (e.g.
 * "PGRST200: Could not find a relationship between 'resumes' and 'resumes'
 * in the schema cache"). Never `details`, which can echo values from the
 * request or row; message and hint name schema objects, not user data.
 */
export function dbErrorSummary(error: { code?: string; message?: string; hint?: string | null } | null | undefined): string {
  if (!error) return "unknown error";
  const clip = (text: string | null | undefined) => (text ? text.replace(/\s+/g, " ").trim().slice(0, 300) : "");
  return [error.code || "no code", clip(error.message), clip(error.hint) ? `hint: ${clip(error.hint)}` : ""].filter(Boolean).join(": ");
}
