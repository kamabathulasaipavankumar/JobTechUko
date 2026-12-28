import { cookies } from "next/headers";
import { readShare, SHARE_COOKIE } from "@/lib/job-share";
import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { trackerToday } from "@jobtechuko/shared";
import { PageContainer } from "@/components/layout/page-container";
import { ConsentGate } from "@/components/consent/consent-gate";
import { consentGateState } from "@/lib/consent";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { createClient } from "@/lib/supabase/server";
import { Tracker } from "./tracker";

export const metadata = { title: "Jobs" };

export default function JobsPage() {
  return <PageContainer><Suspense fallback={<p role="status">Loading jobs…</p>}><List /></Suspense></PageContainer>;
}

async function List() {
  await connection();
  if (!jobsEnabled()) notFound();
  const gate = await consentGateState();
  if (gate.state !== "given") return <ConsentGate />;
  const db = await createClient();
  const [{ data, error }, bases] = await Promise.all([db.from("tracked_jobs")
    .select("id,revision,company,role,location,work_mode,url,status,applied_on,follow_up_on,updated_at,copy_id,copy:resumes(title,email:application_email->>v,letter:cover_letter->>v)")
    .eq("user_id", gate.user.id).order("updated_at", { ascending: false }).order("id").limit(500),
    db.from("resumes").select("id,title").eq("user_id", gate.user.id).is("job_id", null).order("updated_at", { ascending: false }),
  ]);
  if (error || bases.error) return <p role="alert">We couldn’t load your jobs. <a className="underline" href="/jobs">Retry</a></p>;
  const draft = readShare((await cookies()).get(SHARE_COOKIE)?.value);
  const shared = draft && (!draft.owner || draft.owner === gate.user.id)
    ? { id: draft.id, url: draft.url, role: draft.role } : undefined;
  return <Tracker shared={shared} bases={bases.data} initial={data} today={trackerToday()} />;
}
