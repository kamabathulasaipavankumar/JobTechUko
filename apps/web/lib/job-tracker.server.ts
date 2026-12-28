import "server-only";
import { z } from "zod";
import { jobsEnabled } from "./jobs-enabled";
import { createClient } from "./supabase/server";
import { trackedHref } from "./job-tracker";

export async function trackedTarget(owner: string, tracked: unknown) {
  if (!jobsEnabled() || typeof tracked !== "string" || !z.uuid().safeParse(tracked).success) return null;
  const db = await createClient();
  const { data } = await db.from("tracked_jobs").select("id,revision,role,company,description,copy_id")
    .eq("user_id", owner).eq("id", tracked).maybeSingle();
  return data;
}

export async function afterCreate(owner: string, resume: string, tracked?: unknown) {
  const target = await trackedTarget(owner, tracked);
  return target ? trackedHref(resume, target.id) : `/resume/${resume}`;
}
