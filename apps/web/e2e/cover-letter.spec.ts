import { letterMarker as marker, oversizedParagraph } from "../test/letter-overflow";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import { coverLetterResourceId, type Database } from "@jobtechuko/shared";
import { createClient } from "@supabase/supabase-js";
import { extractRawText } from "mammoth";
import { saveCopyForLetter } from "./cover-letter-flow";
import {
  credentials, deleteAllResumes, downloadedPdfText, expect, expectClientError, hasCredentials,
  login, skipTourIfShown, TAILOR_RESUME, test,
} from "./fixtures";

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

// CI writes the throwaway stack into .env.local. Use only the publishable key
// and the test student's own RLS visibility, including for usage assertions.
async function studentDb() {
  const env = parseEnv(await readFile(".env.local", "utf8"));
  const url = new URL(env.NEXT_PUBLIC_SUPABASE_URL!);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("Local CI stack required");
  const db = createClient<Database>(url.origin, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await db.auth.signInWithPassword(credentials);
  if (error) throw new Error("Could not sign in to the local CI stack");
  return db;
}

test.describe("cover letter release", () => {
  test.skip(!hasCredentials || !process.env.CI, "Requires the local CI stack and fake AI");
  let localStack = false;
  test.afterAll(async ({ browser }) => {
    if (localStack) await deleteAllResumes(browser);
  });

  test("save, regenerate, cancel, export, delete and isolate concurrent drafts", async ({ page }) => {
    test.setTimeout(240_000);
    const db = await studentDb();
    localStack = true;
    await login(page);
    await skipTourIfShown(page);
    const id = await saveCopyForLetter(page);
    const letterId = await coverLetterResourceId(id);
    const api = "/api/resume/" + id;
    const origin = new URL(page.url()).origin;
    const card = page.getByRole("region", { name: "Cover letter", exact: true });
    const button = (name: string) => card.getByRole("button", { name, exact: true });
    const paragraph = card.getByLabel("Paragraph 2", { exact: true });
    const saved = card.getByRole("status");
    const copyRow = async () => (await db.from("resumes").select("*").eq("id", id).single().throwOnError()).data;
    const usage = async () => (await db.from("ai_usage").select("resource_id,status")
      .eq("feature", "cover_letter").in("resource_id", [id, letterId]).throwOnError()).data;
    const charges = async () => (await usage()).filter(row => row.status === "succeeded").map(row => row.resource_id).sort();
    const edit = async (value: string) => {
      await paragraph.fill(value);
      await expect(saved).toHaveText("Saved");
      await expect.poll(async () => (await copyRow()).cover_letter).toMatchObject({ paragraphs: expect.arrayContaining([value]) });
    };
    const regenerate = async () => {
      await button("More cover letter actions").click();
      await page.getByRole("menuitem", { name: /Regenerate with AI/ }).click();
      const confirm = page.getByRole("alertdialog", { name: "Replace this cover letter?" });
      await expect(confirm).toBeVisible();
      await confirm.getByRole("button", { name: "Replace it" }).click();
    };

    await test.step("free template, autosave and reopen from dashboard", async () => {
      await button("Use free template").click();
      await expect(card.getByText("Free template", { exact: true })).toBeVisible();
      await edit(marker);
      await page.reload();
      await expect(paragraph).toHaveValue(marker);
      await page.goto("/dashboard");
      const link = page.getByRole("link", { name: /^Open cover letter for / });
      await expect(link).toHaveAttribute("href", "/resume/" + id + "?view=tailoring#cover-letter");
      await link.click();
      await expect(card).toBeInViewport();
      await expect(paragraph).toHaveValue(marker);
      expect(await charges()).toEqual([]);
    });

    await test.step("confirm AI replacement and cancel a second pending request", async () => {
      await regenerate();
      await expect(card.getByText("Drafted with AI", { exact: true })).toBeVisible();
      await expect(paragraph).not.toHaveValue(marker);
      await expect.poll(charges).toEqual([letterId]);
      const previous = (await copyRow()).cover_letter;
      const progress = page.getByRole("dialog", { name: "Drafting your cover letter" });
      await regenerate();
      await expect(progress).toBeVisible();
      await expect.poll(usage, { intervals: [25, 50, 100] }).toContainEqual({ resource_id: letterId, status: "pending" });
      await progress.getByRole("button", { name: "Cancel" }).click();
      await expect(progress).toBeHidden();
      await expect.poll(usage).toContainEqual({ resource_id: letterId, status: "refunded" });
      await expect(card.getByText("Drafted with AI", { exact: true })).toBeVisible();
      expect((await copyRow()).cover_letter).toEqual(previous);
      expect(await charges()).toEqual([letterId]);
    });

    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin });
    const copy = async (value: string) => {
      await button("Copy text").click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain(value);
      return normalize(await page.evaluate(() => navigator.clipboard.readText()));
    };
    const download = async (name: string) => {
      const pending = page.waitForEvent("download");
      await button(name).click();
      return pending;
    };
    const word = async () => {
      const file = await download("Download Word (.docx)");
      expect(file.suggestedFilename()).toMatch(/_Cover_Letter.*\.docx$/);
      return normalize((await extractRawText({ buffer: await readFile(await file.path()) })).value);
    };
    await test.step("Copy, one-page PDF and editable Word have identical text", async () => {
      await edit(marker);
      const text = await copy(marker);
      const file = await download("Download PDF");
      expect(file.suggestedFilename()).toMatch(/_Cover_Letter.*\.pdf$/);
      const pdf = await downloadedPdfText(file, test.info().outputPath("letter.pdf"));
      expect(pdf.totalPages).toBe(1);
      expect(normalize(pdf.text)).toBe(text);
      expect(text.startsWith(TAILOR_RESUME.name)).toBe(true);
      expect(text).toMatch(/Hiring Manager .*Subject: Application for .*Dear Hiring Manager,/);
      expect(text).toContain(marker);
      expect(text.endsWith("Sincerely, " + TAILOR_RESUME.name)).toBe(true);
      expect(await word()).toBe(text);
    });

    await test.step("oversized letter keeps edits and Word and Copy available", async () => {
      const long = oversizedParagraph;
      await edit(long);
      expectClientError(422, api + "/cover-letter/pdf");
      const blocked = page.waitForResponse(response => new URL(response.url()).pathname === api + "/cover-letter/pdf");
      await button("Download PDF").click();
      const response = await blocked;
      expect(response.status()).toBe(422);
      expect(await response.json()).toEqual({ error: "Too long for one page — shorten a paragraph" });
      await expect(card.getByRole("alert")).toContainText("Too long for one page");
      await expect(paragraph).toHaveValue(long);
      const text = await copy(long);
      expect(await word()).toBe(text);
    });

    await test.step("deleting the letter leaves the resume, email and job intact", async () => {
      const email = page.locator("#application-drafts");
      await email.getByRole("button", { name: "Use free template" }).click();
      await expect(email.getByLabel("Message", { exact: true })).toBeVisible();
      const before = await copyRow();
      expect(before.application_email).toMatchObject({ source: "template" });
      const job = async () => (await db.from("jobs").select("*").eq("id", before.job_id!).single().throwOnError()).data;
      const originalJob = await job();
      await button("More cover letter actions").click();
      await page.getByRole("menuitem", { name: "Delete letter" }).click();
      await page.getByRole("alertdialog", { name: "Delete this cover letter?" }).getByRole("button", { name: "Delete letter" }).click();
      await expect(button("Use free template")).toBeEnabled();
      expect(await copyRow()).toEqual({ ...before, cover_letter: null });
      expect(await job()).toEqual(originalJob);
    });

    const generate = (kind: string, previousCreatedAt?: string) => page.request.post(api + "/" + kind, {
      headers: { Origin: origin }, data: { mode: "ai", previousCreatedAt },
    });
    await test.step("email and letter on the same copy each save and charge once", async () => {
      const prior = (await copyRow()).application_email as { createdAt: string };
      const [email, letter] = await Promise.all([generate("application-email", prior.createdAt), generate("cover-letter")]);
      expect([email.status(), letter.status()]).toEqual([200, 200]);
      const row = await copyRow();
      expect(row.application_email).toMatchObject({ source: "ai" });
      expect(row.cover_letter).toMatchObject({ source: "ai" });
      expect(row.application_email).toEqual((await email.json()).draft);
      expect(row.cover_letter).toEqual((await letter.json()).draft);
      expect(await charges()).toEqual([id, letterId, letterId].sort());
    });
    await test.step("duplicate letters return one in_progress conflict and charge once", async () => {
      const prior = (await copyRow()).cover_letter as { createdAt: string };
      const requests = await Promise.all([generate("cover-letter", prior.createdAt), generate("cover-letter", prior.createdAt)]);
      expect(requests.map(r => r.status()).sort()).toEqual([200, 409]);
      expect(await requests.find(r => r.status() === 409)!.json()).toMatchObject({ code: "in_progress" });
      const winner = (await requests.find(r => r.ok())!.json()).draft;
      expect(winner.source).toBe("ai");
      expect((await copyRow()).cover_letter).toEqual(winner);
      expect(await charges()).toEqual([id, letterId, letterId, letterId].sort());
    });
  });
});
