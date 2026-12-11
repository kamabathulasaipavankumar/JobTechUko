import type { Page } from "@playwright/test";
import { TAILOR_JD, deleteAllResumes, expect, field, hasCredentials, login, resumeCard, seedTailorResume, skipTourIfShown, test } from "./fixtures";

/**
 * Review screenshots of the Tailor page (fake provider): Match, Tailor and
 * Save at 1280 and 375 px, plus the tailored card on the dashboard. Its own
 * Playwright project ("screens"), never part of the pass/fail run; runs only
 * with SCREENSHOTS_DIR set. CI (e2e job, this branch) saves them to
 * test-results/screens/ and uploads the "tailor-screens" artifact:
 *   SCREENSHOTS_DIR=test-results/screens pnpm exec playwright test --project=screens
 */
const DIR = process.env.SCREENSHOTS_DIR;

test.describe("tailoring screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Set SCREENSHOTS_DIR (and the e2e credentials) to take review screenshots.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  async function shoot(page: Page, name: string) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 812 });
      await page.waitForTimeout(400); // layout + preview scale settle
      await page.screenshot({ path: `${DIR}/${name}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }

  test("Match, Tailor, Save and the dashboard card", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);
    const baseId = await seedTailorResume(page);

    await page.goto(`/resume/${baseId}/tailor`);
    await field(page, "Job description").fill(TAILOR_JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    await page.getByRole("button", { name: "Check my match" }).click();
    await expect(page.getByRole("button", { name: "Tailor my resume" })).toBeVisible();
    await shoot(page, "1-match");

    await page.getByRole("button", { name: "Tailor my resume" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Review the changes" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("group", { name: /^Suggested change: Projects · / }).first().getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("button", { name: /^Accept new order: / }).first().click();
    await shoot(page, "2-tailor");

    await page.getByRole("button", { name: "Continue to save" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Save your tailored resume" })).toBeVisible();
    await shoot(page, "3-save");

    await page.getByRole("button", { name: "Save tailored resume" }).click();
    await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
    await page.goto("/dashboard");
    await skipTourIfShown(page);
    const card = resumeCard(page, "Asha's resume — Frontend Developer @ Example Tech");
    await expect(card.getByText("Tailored for Frontend Developer", { exact: true })).toBeVisible();
    await shoot(page, "4-dashboard");
    await page.goto(`${page.url().split("?")[0]}?kind=tailored`);
    await expect(card.getByText("Tailored for Frontend Developer", { exact: true })).toBeVisible();
    await card.screenshot({ path: `${DIR}/4-dashboard-card-1280.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(400);
    await card.screenshot({ path: `${DIR}/4-dashboard-card-375.png` });
  });
});
