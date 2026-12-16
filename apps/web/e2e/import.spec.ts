import { fidelityPdf, pngBytes, scannedPdf } from "../test/fixtures/import/fixtures";
import {
  deleteAllResumes,
  downloadPdfFromEditor,
  downloadedPdfText,
  expect,
  expectClientError,
  field,
  hasCredentials,
  importsUsed,
  login,
  openMode,
  previewPage,
  skipTourIfShown,
  test,
} from "./fixtures";

/**
 * Resume import with the fake AI provider (synthetic files only, generated in
 * code: test/fixtures/import). The fake parser reads the uploaded text and
 * leaves the first internship's role empty on purpose, so the review screen
 * always has a highlighted field to fix.
 */
test.describe("resume import", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("a consent refusal during import opens the privacy prompt instead of an error", async ({ page }) => {
    await login(page);
    await skipTourIfShown(page);
    await page.getByRole("link", { name: /^Import resume$|import a PDF or DOCX/ }).first().click();
    await expect(page.locator('[data-consent="given"]')).toBeAttached();
    await page.route("**/api/import", (route) => route.fulfill({
      status: 403, json: { ok: false, code: "consent_required", error: "Unexpected generic error" },
    }));
    expectClientError(403, "/api/import");
    await page.locator('input[type="file"]').setInputFiles({
      name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(fidelityPdf()),
    });
    await page.getByRole("button", { name: "Read my resume" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Your privacy, in short" });
    await expect(dialog).toBeVisible();
    await expect(page.getByText("Unexpected generic error")).toHaveCount(0);
    await dialog.getByRole("button", { name: "I agree" }).click();
    await expect(dialog).toBeHidden();
  });

  test("scanned or image files cost nothing; a PDF imports, is reviewed, fixed and created", async ({ page }) => {
    const fileInput = () => page.locator('input[type="file"]');
    const read = page.getByRole("button", { name: "Read my resume" });
    let before = 0;

    await test.step("log in and note the import count", async () => {
      await login(page);
      await skipTourIfShown(page);
      before = await importsUsed(page);
    });

    await test.step("the dashboard's Import resume button opens the import page", async () => {
      // "Import resume" in the welcome card, or "or import a PDF or DOCX" in the empty state.
      await page.getByRole("link", { name: /^Import resume$|import a PDF or DOCX/ }).first().click();
      await expect(page.getByRole("heading", { level: 1, name: "Import your resume" })).toBeVisible();
      await expect(page.getByText(/import counts even if you cancel/)).toBeVisible();
    });

    await test.step("a scanned PDF shows the message and uses no quota", async () => {
      expectClientError(422, "/api/import");
      await fileInput().setInputFiles({ name: "scanned.pdf", mimeType: "application/pdf", buffer: Buffer.from(scannedPdf()) });
      await read.click();
      await expect(
        page.getByText("This looks like a scanned resume. Upload the original PDF/DOCX or paste the text instead.", { exact: true }),
      ).toBeVisible();
    });

    await test.step("a photo renamed to .pdf is caught by its bytes and uses no quota", async () => {
      expectClientError(415, "/api/import");
      await page.getByRole("button", { name: "Remove scanned.pdf" }).click();
      await fileInput().setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(pngBytes()) });
      await read.click();
      await expect(page.getByText(/^That's an image, not a document\./)).toBeVisible();
      await page.reload();
      expect(await importsUsed(page)).toBe(before);
    });

    await test.step("a text PDF is read and shown for review, with the missing role highlighted", async () => {
      await fileInput().setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(fidelityPdf()) });
      await read.click();
      await expect(page.getByRole("heading", { level: 1, name: "Check your imported resume" })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("heading", { name: "Please check" })).toBeVisible();
      await expect(field(page, "Full name")).toHaveValue("Ananya Iyer");
      await expect(field(page, "Email")).toHaveValue("ananya.iyer@example.com");
      await expect(field(page, "Headline")).toHaveValue("Final-year B.Tech CSE student · Aspiring backend developer");
      await expect(field(page, "Phone")).toHaveValue("+91-9876543210");
      await expect(page.getByRole("region", { name: "Experience" }).getByText("Needs fixing").first()).toBeVisible();
      await expect(field(page, "Role")).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByRole("button", { name: "Create resume" })).toBeDisabled();
    });

    await test.step("keep reviewing preserves the import after a discard prompt", async () => {
      const cancel = page.getByRole("button", { name: "Cancel", exact: true });
      await cancel.click();
      const discard = page.getByRole("alertdialog", { name: "Discard this import?", exact: true });
      await expect(discard.getByRole("button", { name: "Discard", exact: true })).toBeVisible();
      await discard.getByRole("button", { name: "Keep reviewing" }).click();
      await expect(discard).toBeHidden();
      await expect(cancel).toBeFocused();
      await expect(field(page, "Full name")).toHaveValue("Ananya Iyer");
    });

    await test.step("the review screen fits a 375px phone", async () => {
      const size = page.viewportSize();
      await page.setViewportSize({ width: 375, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      if (size) await page.setViewportSize(size);
    });

    await test.step("fix the role, set a title and create the resume", async () => {
      await field(page, "Role").fill("Backend Developer Intern");
      await field(page, "Role").blur();
      await expect(page.getByText("Looks good. You can change anything later in the editor.")).toBeVisible();
      await field(page, "Resume title").fill("Imported from PDF");
      await page.getByRole("button", { name: "Create resume" }).click();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
    });

    await test.step("the editor shows the imported data and the import counted once", async () => {
      await expect(page.getByRole("heading", { level: 1, name: "Imported from PDF" })).toBeVisible();
      await expect(field(page, "Full name")).toHaveValue("Ananya Iyer");
      await expect(page.getByRole("button", { name: /^ATS score \d+ out of 100/ })).toBeVisible();
      if ((page.viewportSize()?.width ?? 0) < 768) await openMode(page, "Preview");
      const preview = previewPage(page);
      for (const text of ["PSG College of Technology", "Backend Developer Intern", "Used by 400+ students across two batches."]) {
        await expect(preview).toContainText(text);
      }
      await page.reload();
      const exact = ["Final-year B.Tech CSE student · Aspiring backend developer", "+91-9876543210", "May 2025 to July 2025"];
      for (const [width, height] of [[1280, 720], [375, 667]] as const) {
        await page.setViewportSize({ width, height });
        if (width === 375) await openMode(page, "Preview");
        for (const text of exact) await expect(previewPage(page)).toContainText(text);
        await test.info().attach(`import-fidelity-${width}`, {
          body: await page.screenshot({ animations: "disabled" }), contentType: "image/png",
        });
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      const pdf = await downloadPdfFromEditor(page);
      const { text } = await downloadedPdfText(pdf, test.info().outputPath("imported.pdf"));
      for (const value of exact) expect(text).toContain(value);
      await page.reload();
      expect(await importsUsed(page)).toBe(before + 1);
    });
  });
});
