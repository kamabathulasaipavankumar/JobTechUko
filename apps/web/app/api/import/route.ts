import { resumeImportTask } from "@resumora/ai";
import {
  IMPORT_PASTE_MAX_CHARS,
  IMPORT_PASTE_MIN_CHARS,
  MAX_RESUMES_PER_USER,
  RESUME_UPLOAD_MAX_BYTES,
  capImportText,
  finishImport,
  looksScanned,
  nextMonthlyReset,
  normalizeExtractedText,
  redactContacts,
  type ImportErrorCode,
  type ImportResponse,
} from "@resumora/shared";
import { getApiUser } from "@/lib/auth";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { IMPORT_ERROR_MESSAGE, IMPORT_ERROR_STATUS, ImportFileError } from "@/lib/import/errors";
import { extractResumeText } from "@/lib/import/extract";
import { createClient } from "@/lib/supabase/server";

/**
 * POST /api/import: a resume file (multipart `file`: PDF or DOCX) or pasted text
 * (multipart or JSON `text`) → a parsed, possibly incomplete Resume for the
 * review screen. A Route Handler, not a Server Action, so the mobile app can
 * call it too (B6). Nothing is saved here: the review screen creates the resume.
 *
 * Order (no quota is used until the text is known to be usable):
 *  1. same-origin + signed in            4. magic bytes, page / zip limits, extraction (timeout)
 *  2. body size (4 MB)                   5. scanned / too-short text → message, no quota
 *  3. resume cap (50) not reached        6. redact contacts → AI (metered "import"; refunded on any failure)
 *                                        7. restore, ground (never invent), map, warnings (post-process)
 *
 * Privacy: the file is read into memory and dropped when this returns. It is
 * never written to disk or Storage, and logs only ever contain error codes.
 */

// Node.js is the default runtime (the `runtime` option isn't allowed with cacheComponents).
export const maxDuration = 60;

/** The file plus multipart overhead. Vercel's own limit is 4.5 MB. */
const BODY_LIMIT = RESUME_UPLOAD_MAX_BYTES + 64 * 1024;

function reply(body: ImportResponse, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function fail(code: ImportErrorCode, error = IMPORT_ERROR_MESSAGE[code], status = IMPORT_ERROR_STATUS[code]) {
  return reply({ ok: false, code, error }, status);
}

/** Browsers: only our own pages may post here (cookies are SameSite=Lax too). Apps send no Origin. */
function isSameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

type Input = { kind: "file"; bytes: Uint8Array } | { kind: "text"; text: string };

async function readInput(request: Request): Promise<Input | ImportErrorCode> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
    return typeof body?.text === "string" ? { kind: "text", text: body.text } : "empty";
  }
  if (!type.includes("multipart/form-data")) return "unsupported_type";
  const form = await request.formData().catch(() => null);
  if (!form) return "empty";
  const file = form.get("file");
  if (file instanceof File) {
    if (file.size === 0) return "empty";
    if (file.size > RESUME_UPLOAD_MAX_BYTES) return "too_large";
    return { kind: "file", bytes: new Uint8Array(await file.arrayBuffer()) };
  }
  const text = form.get("text");
  return typeof text === "string" ? { kind: "text", text } : "empty";
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("forbidden");
  const user = await getApiUser();
  if (!user) return fail("unauthorized");
  if (Number(request.headers.get("content-length") ?? 0) > BODY_LIMIT) return fail("too_large");

  const input = await readInput(request);
  if (typeof input === "string") return fail(input);

  // Don't spend an import the student couldn't save.
  const supabase = await createClient();
  const { count, error: countError } = await supabase
    .from("resumes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);
  if (countError) {
    console.error("import: resume count failed", countError.code);
    return fail("ai");
  }
  if ((count ?? 0) >= MAX_RESUMES_PER_USER) return fail("resume_limit");

  // Text, checked before any quota is reserved.
  let sourceText: string;
  if (input.kind === "file") {
    try {
      const extracted = await extractResumeText(input.bytes);
      sourceText = normalizeExtractedText(extracted.text);
      if (looksScanned(sourceText, extracted.pages)) return fail(extracted.kind === "pdf" ? "scanned" : "no_text");
    } catch (error) {
      if (error instanceof ImportFileError) return fail(error.code);
      console.error("import: extraction failed", aiErrorCode(error));
      return fail("unreadable");
    }
  } else {
    if (input.text.length > IMPORT_PASTE_MAX_CHARS) return fail("text_too_long");
    sourceText = normalizeExtractedText(input.text);
    if (sourceText.length < IMPORT_PASTE_MIN_CHARS || looksScanned(sourceText)) return fail("text_too_short");
  }

  const { text, truncated } = capImportText(sourceText);
  const { text: redacted, values } = redactContacts(text);
  try {
    const result = await runAi(resumeImportTask, { text: redacted }, {
      postProcess: (draft) => {
        const done = finishImport(draft, { values, sourceText: text, truncated, newId: () => crypto.randomUUID() });
        return { data: done, droppedSuggestions: done.dropped };
      },
    });
    return reply({ ok: true, ...result.data });
  } catch (error) {
    console.error("import: AI failed", aiErrorCode(error), aiErrorAttempts(error));
    const status = (error as { name?: string })?.name === "QuotaError" ? 429 : 503;
    return fail("ai", aiErrorMessage(error, nextMonthlyReset(new Date())), status);
  }
}
