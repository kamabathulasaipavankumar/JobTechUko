import type { Locator, Page } from "@playwright/test";
import { expectClientError, TAILOR_JD, deleteAllResumes, expect, field, hasCredentials, login, openMode, seedTailorResume, skipTourIfShown, test } from "./fixtures";

/**
 * Review screenshots of a tailored copy's "Application email" card (Phase 4,
 * fake provider): the empty state, a template draft, the AI progress dialog,
 * the 409 message, an "AI wasn't used" notice, and the phone view. Its own
 * Playwright project ("screens"), never part of the pass/fail run (the e2e
 * tests are Phase 5). CI uploads them with the other review screenshots:
 *   SCREENSHOTS_DIR=test-results/screens pnpm exec playwright test --project=screens
 *
 * The 409 and the fallback notice are SIMULATED with page.route (the fake
 * provider never runs out of quota): only for the picture; the e2e tests
 * check the real paths.
 */
const DIR = process.env.SCREENSHOTS_DIR;
const ROUTE = /\/api\/resume\/[0-9a-f-]{36}\/application-email$/;
const JD = `${TAILOR_JD}\nTo apply, send your resume to careers@example-tech.example with the subject "Frontend Developer - <your name>".`;

test.describe("application email screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Set SCREENSHOTS_DIR (and the e2e credentials) to take review screenshots.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  /** The card at 1280 and 375 (a tall viewport: the Tailoring panel scrolls on its own from md). */
  async function shootCard(page: Page, card: Locator, name: string) {
    for (const width of [1280, 375, 1920]) {
      await page.setViewportSize({ width, height: 2600 });
      await page.waitForTimeout(400);
      await card.scrollIntoViewIfNeeded();
      await card.screenshot({ path: `${DIR}/email-${name}-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }

  test("Application email: empty, template, AI progress, 409, fallback, phone", async ({ page }) => {
    test.setTimeout(240_000);
    page.on("dialog", (dialog) => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()));
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);
    const baseId = await seedTailorResume(page);

    // A tailored copy: match, tailor, accept one change, save.
    await page.goto(`/resume/${baseId}?view=tailoring`);
    await field(page, "Job description").fill(JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    await page.getByRole("button", { name: "Check my match" }).click();
    await page.getByRole("button", { name: "Tailor my resume" }).click({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 2, name: "Suggested changes" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("button", { name: "Save as new resume" }).click();
    await page.getByRole("button", { name: "Save tailored resume" }).click();
    await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
    // The save toast: its action under the message, the whole toast below the app header, at both widths.
    const next = page.getByRole("button", { name: "Next: draft an application email" });
    await expect(next).toBeVisible();
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 812 });
      await page.waitForTimeout(300);
      const [toastBox, headerBox] = await Promise.all([
        page.locator("[data-sonner-toast]").first().boundingBox(),
        page.locator("header").first().boundingBox(),
      ]);
      expect(toastBox && headerBox && toastBox.y >= headerBox.y + headerBox.height, "the toast starts below the app header").toBe(true);
      await page.screenshot({ path: `${DIR}/email-0-next-link-${width}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    // Clicked on the new copy's Edit view: the editor switches to Tailoring and focuses the card.
    await next.click();
    await expect(page.getByRole("heading", { level: 2, name: "Application email" })).toBeFocused();

    const card = page.locator("#application-drafts");
    await expect(card.getByRole("heading", { level: 2, name: "Application email" })).toBeVisible();
    await shootCard(page, card, "1-empty");

    await card.getByRole("button", { name: "Use free template" }).click();
    await expect(card.getByLabel("Subject", { exact: true })).toBeVisible({ timeout: 30_000 });
    await shootCard(page, card, "2-template-draft");

    const to = card.getByLabel("To (optional)");
    const original = await to.inputValue();
    await to.fill("recruiter@gmail.com");
    await expect(card.getByRole("note").first()).toBeVisible();
    await shootCard(page, card, "warning");
    await to.fill(original);
    await expect(card.locator('[data-email-save="saved"]')).toBeVisible();
    for (const width of [375, 1280, 1920]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await card.getByRole("button", { name: "More email actions" }).click();
      const replace = page.getByRole("menuitem", { name: /Regenerate with AI/ });
      await expect(replace).toBeVisible();
      await page.screenshot({ path: `${DIR}/email-menu-${width}.png` });
      await replace.click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await page.screenshot({ path: `${DIR}/email-replace-${width}.png` });
      await page.getByRole("button", { name: "Keep my draft" }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
    }

    // Phones: the whole page with the card in view (bottom tabs, dialogs within 85dvh).
    await page.setViewportSize({ width: 375, height: 812 });
    await card.getByRole("heading", { name: "Application email" }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/email-6-mobile-375.png` });
    await card.getByRole("button", { name: "More email actions" }).click();
    await page.getByRole("menuitem", { name: "Delete draft" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.screenshot({ path: `${DIR}/email-6-mobile-delete-dialog-375.png` });
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await page.setViewportSize({ width: 1280, height: 900 });

    // The real AI request (the fake provider waits 1.5 s): the progress dialog with Cancel and its note.
    await card.getByRole("button", { name: "More email actions" }).click();
    await page.getByRole("menuitem", { name: /Regenerate with AI/ }).click();
    await page.getByRole("button", { name: "Replace it" }).click();
    const progress = page.getByRole("dialog", { name: "Drafting your email" });
    await expect(progress).toBeVisible();
    await page.screenshot({ path: `${DIR}/email-3-ai-progress-1280.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ path: `${DIR}/email-3-ai-progress-375.png` });
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(progress).toBeHidden({ timeout: 30_000 });

    expectClientError(409, `/api${new URL(page.url()).pathname}/application-email`);
    // Simulated: a draft already running for this copy (409).
    await page.route(ROUTE, (route) =>
      route.fulfill({ status: 409, json: { ok: false, error: "An email for this resume is already being drafted.", code: "in_progress" } }),
    );
    await card.getByRole("button", { name: "More email actions" }).click();
    await page.getByRole("menuitem", { name: /Regenerate with AI/ }).click();
    await page.getByRole("button", { name: "Replace it" }).click();
    await expect(card.getByRole("alert")).toContainText("already being generated");
    await shootCard(page, card, "4-409");
    await page.unroute(ROUTE);

    // Simulated: AI wasn't used (quota): the real template, labelled as a fallback.
    await page.route(ROUTE, async (route) => {
      const body = JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown>;
      const response = await route.fetch({ postData: JSON.stringify({ ...body, mode: "template" }) });
      const json = (await response.json()) as { ok: boolean; draft?: Record<string, unknown> };
      await route.fulfill({ response, json: json.ok ? { ...json, draft: { ...json.draft, templateReason: "quota" } } : json });
    });
    await card.getByRole("button", { name: "More email actions" }).click();
    await page.getByRole("menuitem", { name: /Regenerate with AI/ }).click();
    await page.getByRole("button", { name: "Replace it" }).click();
    await expect(card.getByText("AI wasn't used.")).toBeVisible({ timeout: 30_000 });
    await shootCard(page, card, "5-fallback");
    await page.unroute(ROUTE);
    await openMode(page, "Edit");
  });
});
