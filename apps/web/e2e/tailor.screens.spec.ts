import type { Page } from "@playwright/test";
import {
  TAILOR_JD,
  deleteAllResumes,
  expect,
  field,
  hasCredentials,
  login,
  openMode,
  resumeCard,
  seedTailorResume,
  skipTourIfShown,
  test,
} from "./fixtures";

/**
 * Review screenshots of the editor's Tailoring mode (fake provider) at 1280
 * and 375 px: before a match, after the match, the proposals with two changes
 * accepted (and, on phones, the Preview tab and the viewport scrolled to the
 * last card above the Save bar), the save dialog, a tailored
 * copy's view and the tailored card on the dashboard. Its own Playwright
 * project ("screens"), never part of the pass/fail run; runs only with
 * SCREENSHOTS_DIR set. CI (e2e job, this branch) saves them to
 * test-results/screens/ and uploads the "tailor-screens" artifact:
 *   SCREENSHOTS_DIR=test-results/screens pnpm exec playwright test --project=screens
 */
const DIR = process.env.SCREENSHOTS_DIR;

test.describe("tailoring screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Set SCREENSHOTS_DIR (and the e2e credentials) to take review screenshots.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  async function shoot(page: Page, name: string, widths: readonly number[] = [1280, 375]) {
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 812 });
      await page.waitForTimeout(400); // layout + preview scale settle
      await page.screenshot({ path: `${DIR}/${name}-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }

  test("Tailoring mode: match, proposals, save, the copy and the dashboard card", async ({ page }) => {
    test.setTimeout(240_000);
    page.on("dialog", (dialog) => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()));
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);
    const baseId = await seedTailorResume(page);

    await page.goto(`/resume/${baseId}?view=tailoring`);
    await expect(page.getByRole("heading", { level: 2, name: "Tailor this resume to a job" })).toBeVisible();
    await shoot(page, "1-before-match");

    await field(page, "Job description").fill(TAILOR_JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    await page.getByRole("button", { name: "Check my match" }).click();
    await expect(page.getByRole("button", { name: "Tailor my resume" })).toBeVisible({ timeout: 30_000 });
    await shoot(page, "2-match");

    await page.getByRole("button", { name: "Tailor my resume" }).click();
    await expect(page.getByRole("heading", { level: 2, name: "Suggested changes" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("group", { name: /^Suggested change: Projects · / }).first().getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("button", { name: /^Accept new order: / }).first().click();
    await shoot(page, "3-cards");

    // Phones, the viewport only (not the full page), scrolled to the bottom: the last card's
    // buttons sit above the sticky Save bar, which sits above the bottom tabs.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(400);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(300);
    const lastButton = page.locator("#workspace-panel-tailoring [role=\"group\"] button:visible").last();
    const saveBar = page.locator("[data-save-bar]");
    const [button, bar] = await Promise.all([lastButton.boundingBox(), saveBar.boundingBox()]);
    expect(button && bar && button.y + button.height <= bar.y, "the last card's buttons clear the Save bar").toBe(true);
    await page.screenshot({ path: `${DIR}/3-cards-bottom-375.png` });
    await page.setViewportSize({ width: 1280, height: 900 });

    // Phones: the tailored copy in the Preview tab.
    await page.setViewportSize({ width: 375, height: 812 });
    await openMode(page, "Preview");
    await expect(page.getByRole("region", { name: "Tailored copy" })).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${DIR}/3-preview-375.png`, fullPage: true });
    await openMode(page, "Tailoring");
    await page.setViewportSize({ width: 1280, height: 900 });

    await page.getByRole("button", { name: "Save as new resume" }).click();
    await expect(page.getByRole("dialog", { name: "Save as a new resume?" })).toBeVisible();
    await shoot(page, "4-save-dialog");

    await page.getByRole("button", { name: "Save tailored resume" }).click();
    await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
    await openMode(page, "Tailoring");
    await expect(page.getByRole("heading", { level: 2, name: /^Tailored for / })).toBeVisible();
    await shoot(page, "5-copy");

    await page.goto("/dashboard");
    await skipTourIfShown(page);
    const card = resumeCard(page, "Asha's resume — Frontend Developer @ Example Tech");
    await expect(card.getByText("Tailored for Example Tech", { exact: true })).toBeVisible();
    await shoot(page, "6-dashboard");
    await page.goto(`${page.url().split("?")[0]}?kind=tailored`);
    await expect(card.getByText("Tailored for Example Tech", { exact: true })).toBeVisible();
    await card.screenshot({ path: `${DIR}/6-dashboard-card-1280.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(400);
    await card.screenshot({ path: `${DIR}/6-dashboard-card-375.png` });
  });
});
