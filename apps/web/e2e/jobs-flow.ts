import type { Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { credentials, expect, login, skipTourIfShown } from "./fixtures";

export async function openJobs(page: Page) {
  const url = process.env.E2E_LOCAL_URL ?? "";
  if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Disposable local CI stack only");
  const db = createClient(url, process.env.E2E_LOCAL_KEY ?? "", { auth: { persistSession: false, autoRefreshToken: false } });
  const { data } = await db.auth.signInWithPassword(credentials);
  if (!data.user) throw new Error("Tracker fixture login failed");
  await db.from("tracked_jobs").delete().eq("user_id", data.user.id).throwOnError();
  await login(page);
  await skipTourIfShown(page);
  await page.goto("/jobs");
  await expect(page.getByRole("button", { name: "Add job" })).toBeEnabled();
  await expect(page.getByText("No saved jobs yet")).toBeVisible();
  return db;
}

export async function addJob(page: Page, role: string, company: string, location: string) {
  await page.getByRole("button", { name: "Add job" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Role", { exact: true }).fill(role);
  await dialog.getByLabel("Company", { exact: true }).fill(company);
  await dialog.getByLabel("Location").fill(location);
  await dialog.getByRole("button", { name: "Save job" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("heading", { name: role, exact: true })).toBeVisible();
}
