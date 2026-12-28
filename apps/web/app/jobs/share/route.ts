import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { encodeShare, extractShare, SHARE_COOKIE, SHARE_SECONDS, shareOptions } from "@/lib/job-share";

const limit = 16 * 1024;
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };
const invalid = (status: number) => new Response("Share a valid job link or paste it in Jobs.", { status, headers });

export async function POST(request: Request) {
  if (!jobsEnabled()) return new Response("Not found", { status: 404, headers });
  if (Number(request.headers.get("content-length")) > limit) return invalid(413);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded")
    return invalid(415);
  const reader = request.body?.getReader();
  if (!reader) return invalid(400);
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > limit) {
        void reader.cancel().catch(() => undefined);
        return invalid(413);
      }
      bytes.set(value, size);
      size += value.length;
    }
  } catch {
    return invalid(400);
  }
  const input = extractShare(new URLSearchParams(new TextDecoder().decode(bytes.subarray(0, size))));
  if (!input) return invalid(400);
  const user = await getApiUser();
  const value = { ...input, owner: user?.id ?? null, id: crypto.randomUUID(), expires: Date.now() + SHARE_SECONDS * 1000 };
  let encoded = encodeShare(value);
  if (encoded.length > 3900) encoded = encodeShare({ ...value, role: "" });
  if (encoded.length > 3900) return invalid(413);
  const response = new NextResponse(null, {
    status: 303, headers: { ...headers, Location: user ? "/jobs" : "/login?next=%2Fjobs" },
  });
  response.cookies.set(SHARE_COOKIE, encoded, { ...shareOptions, maxAge: SHARE_SECONDS });
  return response;
}
