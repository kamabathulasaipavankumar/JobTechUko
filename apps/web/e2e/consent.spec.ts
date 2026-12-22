import { CURRENT_CONSENT_VERSION, ResumeSchema, sampleResume } from "@jobtechuko/shared";
import { createClient } from "@supabase/supabase-js";
import { expect, login, skipTourIfShown, test, waitForSaved } from "./fixtures";

test.describe("server consent gate", () => {
  test.skip(!process.env.CI, "Disposable accounts on the local CI stack only.");

  for (const kind of ["NULL", "OLD"]) {
    test(`${kind} consent blocks protected HTML, writes and downloads until acceptance`, async ({ page }) => {
      const url = process.env.E2E_LOCAL_URL ?? "";
      if (!["localhost", "127.0.0.1"].includes(new URL(url).hostname)) throw new Error("Local CI only");
      const account = {
        email: process.env[`E2E_${kind}_EMAIL`] ?? "",
        password: process.env[`E2E_${kind}_PASSWORD`] ?? "",
      };
      const db = createClient(url, process.env.E2E_LOCAL_KEY ?? "", {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await db.auth.signInWithPassword(account);
      if (error || !data.user) throw new Error("Consent fixture login failed");
      const version = async () => (await db.from("profiles").select("consent_version").single().throwOnError()).data.consent_version;
      expect(await version()).toBe(kind === "NULL" ? null : "2026-12-03");
      const title = "PrivateGateTitle" + kind;
      const resume = ResumeSchema.parse(sampleResume);
      resume.personal.fullName = "PrivateGateName" + kind;
      const { data: row } = await db.from("resumes").insert({
        user_id: data.user.id, title, data: resume, template_id: resume.meta.templateId,
      }).select("id").single().throwOnError();
      const snapshot = async () => ({
        resumes: (await db.from("resumes").select("*").throwOnError()).data,
        usage: (await db.from("ai_usage").select("id").throwOnError()).data,
      });
      const before = await snapshot();
      const dashboard = "/dashboard?intent=build";
      const editor = `/resume/${row.id}?section=summary`;
      const dialog = page.getByRole("alertdialog", { name: "Your privacy, in short" });
      await login(page, account);
      await dialog.getByRole("button", { name: "Log out" }).click();
      await expect(page).toHaveURL(/\/login$/);
      await login(page, account);
      if (kind === "NULL") {
        await page.setViewportSize({ width: 375, height: 667 });
        await page.emulateMedia({ reducedMotion: "reduce" });
      }
      const paths = kind === "NULL" ? [dashboard, editor] : [editor, dashboard];
      for (const path of paths) {
        const response = await page.goto(path);
        await expect(dialog).toBeVisible();
        const html = await response!.text();
        for (const secret of [title, resume.personal.fullName]) {
          expect(html).not.toContain(secret);
          await expect(page.locator("body")).not.toContainText(secret);
        }
        // Direct document load: even an inert app shell must be absent behind the modal.
        await expect(page.locator("main, [data-onboarding]")).toHaveCount(0);
        await expect(dialog.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
        await expect(dialog.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
        expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await page.keyboard.press("Escape");
        await expect(dialog).toBeVisible();
      }
      await dialog.getByRole("button", { name: "Delete account" }).press("Enter");
      await page.getByRole("alertdialog", { name: "Delete account?" }).getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeVisible();

      const api = `/api/resume/${row.id}`;
      for (const result of [
        await page.request.post(api + "/analysis"),
        await page.request.get(api + "/pdf"),
        await page.request.get(api + "/cover-letter/pdf"),
        await page.request.get(api + "/cover-letter/docx"),
      ]) {
        expect(result.status()).toBe(403);
        expect(await result.json()).toMatchObject({ reason: "consent_required" });
      }
      expect(await snapshot()).toEqual(before);
      const original = page.url();
      await dialog.getByRole("button", { name: "I agree" }).click();
      await expect(page.locator('[data-consent="given"]')).toBeAttached();
      await expect(page).toHaveURL(original);
      expect(await version()).toBe(CURRENT_CONSENT_VERSION);
      await skipTourIfShown(page);
      await expect(page.getByRole("main")).toContainText(title);
      await page.reload();
      await expect(page.locator('[data-consent="given"]')).toBeAttached();
      await expect(dialog).toHaveCount(0);
      await skipTourIfShown(page);
      await expect(page.getByRole("main")).toContainText(title);
      if (kind === "OLD") {
        await page.goto(editor);
        await page.getByRole("switch", {name:"Edit on the page"}).click();
        const bullet = page.locator('[data-find*=":bullets:"]').first();
        await bullet.click();
        const input = page.locator("[data-inline-input]");
        await input.fill("Already saved evidence");
        await waitForSaved(page);
        await db.rpc("record_consent", {p_version:"2026-12-03"}).throwOnError();
        await input.fill("Blocked change");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", {name:"I agree"}).click();
        await expect(bullet).toHaveText("Already saved evidence");
        await page.reload();
        await expect(bullet).toHaveText("Already saved evidence");
      }
    });
  }

  test("current consent opens the dashboard without prompting", async ({ page }) => {
    await login(page);
    await expect(page.locator('[data-consent="given"]')).toBeAttached();
    await skipTourIfShown(page);
    // Next can retain the previous login route in a hidden Activity.
    const main = page.getByRole("main");
    await expect(main).toBeVisible();
    await expect(main.getByRole("heading", { level: 1, name: /^Welcome/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log in", exact: true })).toHaveCount(0);
    await expect(page.getByRole("alertdialog", { name: "Your privacy, in short" })).toHaveCount(0);
  });
});
