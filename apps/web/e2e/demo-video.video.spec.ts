import { mkdirSync, writeFileSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { test, expect, type Page } from "@playwright/test";
import { CURRENT_CONSENT_VERSION, sampleResume } from "@jobtechuko/shared";
import { chooseMenuItem, field, login, openSection, openTemplates, closeTemplates, waitForSaved } from "./fixtures";
import { addJob } from "./jobs-flow";

/**
 * The landing hero's demo video (CI job `demo-video`, branch refresh-landing
 * only; scripts/encode-demo-video.sh turns the raw recording into WebM, MP4
 * and a WebP poster). A fresh synthetic account on the throwaway local stack,
 * fake AI, and only features that never call AI: edit a bullet with the live
 * preview, the ATS score, switching templates, the PDF download, adding a job.
 * No real account or email is ever on screen (the header shows initials only).
 */
const out = process.env.DEMO_VIDEO_DIR;
const stack = process.env.E2E_LOCAL_URL;
test.skip(!out || !stack || !["localhost", "127.0.0.1"].includes(new URL(stack).hostname), "Disposable local stack only");

const SIZE = { width: 1280, height: 800 };
const beat = (page: Page, ms = 900) => page.waitForTimeout(ms);

test("landing demo video", async ({ browser, baseURL }) => {
  test.setTimeout(240_000);
  // Setup, not recorded: a confirmed, consented synthetic user with Ananya's resume.
  const db = createClient(stack!, process.env.E2E_LOCAL_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const account = { email: `demo-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID() };
  const signup = await db.auth.signUp({ ...account,
    options: { data: { full_name: sampleResume.personal.fullName, consent_version: CURRENT_CONSENT_VERSION } } });
  const userId = signup.data.user?.id;
  expect(signup.data.session && userId, "local auto-confirmed signup").toBeTruthy();
  await db.from("profiles").update({ getting_started_dismissed_at: new Date().toISOString() }).eq("id", userId!).throwOnError();
  const { data: row } = await db.from("resumes")
    .insert({ user_id: userId!, title: "Ananya Iyer – Backend", data: sampleResume, template_id: "classic" })
    .select("id").single().throwOnError();

  const setup = await browser.newContext({ baseURL, viewport: SIZE });
  const signIn = await setup.newPage();
  await login(signIn, account);
  const storageState = await setup.storageState();
  await setup.close();

  // Recorded: the clock starts when the context opens; the encoder trims to `start`.
  const opened = Date.now();
  const context = await browser.newContext({ baseURL, viewport: SIZE, storageState, reducedMotion: "no-preference",
    recordVideo: { dir: out + "/raw", size: SIZE }, acceptDownloads: true });
  await context.addInitScript(id => {
    for (const key of [`resumora:tour:v2:${id}`, `resumora:tour:analysis:v1:${id}`]) localStorage.setItem(key, new Date().toISOString());
  }, userId!);
  const page = await context.newPage();
  await page.goto(`/resume/${row!.id}?section=experience`);
  await openSection(page, "Experience");
  const bullet = field(page, "Bullet 1");
  if (!(await bullet.isVisible())) await page.getByRole("button", { name: /Backend Developer Intern/ }).first().click();
  await expect(bullet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await beat(page, 600);
  const start = (Date.now() - opened) / 1000;

  // 1. Edit a bullet: the preview follows every keystroke.
  const text = sampleResume.experience[0]!.bullets[0]!;
  await bullet.click();
  await bullet.fill("");
  await bullet.pressSequentially(text, { delay: 45 });
  await waitForSaved(page);
  await beat(page);

  // 2. The ATS score (rule-based: no AI call).
  await page.getByRole("button", { name: /^ATS score \d+ out of 100/ }).click();
  await expect(page.getByText(/points to reach 80\+|Fits on one page|ATS/).first()).toBeVisible();
  await beat(page, 2200);

  // 3. Switch templates; the preview changes at once.
  await openTemplates(page);
  for (const name of ["Modern", "Compact", "Classic"]) {
    const radio = page.getByRole("radio", { name, exact: true }).locator("visible=true");
    await page.locator("label").filter({ has: radio }).click();
    await expect(radio).toBeChecked();
    await beat(page, 1300);
  }
  await closeTemplates(page);

  // 4. Download the PDF.
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    chooseMenuItem(page.getByRole("button", { name: "Download", exact: true }), "PDF"),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  await beat(page, 1500);

  // 5. Save a job in the tracker.
  await page.goto("/jobs");
  await expect(page.getByRole("button", { name: "Add job" })).toBeEnabled();
  await beat(page, 600);
  await addJob(page, "Backend Developer", "Example Payments Pvt. Ltd.", "Bengaluru");
  await beat(page, 2000);
  const end = (Date.now() - opened) / 1000;

  await context.close();
  mkdirSync(out!, { recursive: true });
  await copyFile(await page.video()!.path(), out + "/raw.webm");
  writeFileSync(out + "/timing.json", JSON.stringify({ start, end }));
});
