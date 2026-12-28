import { jobsEnabled } from "@/lib/jobs-enabled";
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/jobs" && request.method !== "POST" && !jobsEnabled()) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    // Every path except Next.js internals and static assets.
    "/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
