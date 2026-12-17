import { layoutPdf, twoColumnPdf } from "../test/fixtures/import/fixtures";
import {
  deleteAllResumes,
  designPanel,
  expect,
  hasCredentials,
  importPdfToReview,
  login,
  openTemplates,
  skipTourIfShown,
  test,
} from "./fixtures";

/**
 * Review screenshots of "Your original layout" at 1280 and 375 px: the import
 * review (detected, and the two-column fallback message) and the editor's
 * template picker with "From your PDF" first. Also checks that nothing scrolls
 * sideways at 375 px. Part of the "screens" project; runs only with
 * SCREENSHOTS_DIR set:
 *   SCREENSHOTS_DIR=test-results/screens pnpm exec playwright test --project=screens
 */
const DIR = process.env.SCREENSHOTS_DIR;

test.describe("original layout screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Set SCREENSHOTS_DIR (and the e2e credentials) to take review screenshots.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  const noSideScroll = async (page: import("@playwright/test").Page) =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "the page doesn't scroll sideways").toBeLessThanOrEqual(0);

  async function shoot(page: import("@playwright/test").Page, name: string) {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 812 });
      await page.waitForTimeout(400); // layout + preview scale settle
      await page.screenshot({ path: `${DIR}/${name}-${width}.png` });
      if (width === 375) await noSideScroll(page);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  }

  test("import review and picker at 1280 and 375", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);

    await importPdfToReview(page, twoColumnPdf());
    await page.getByText("Original layout not available").scrollIntoViewIfNeeded();
    await shoot(page, "original-1-review-two-column");
    // Discard it (a kept draft would come back on the import page).
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page.getByRole("alertdialog", { name: "Discard this import?", exact: true }).getByRole("button", { name: "Discard", exact: true }).click();
    await page.waitForURL(/\/dashboard/);
    await skipTourIfShown(page);

    await importPdfToReview(page, layoutPdf("campus"));
    await page.getByText("Your original layout was detected").scrollIntoViewIfNeeded();
    await shoot(page, "original-2-review-detected");

    await page.getByRole("button", { name: "Create resume" }).click();
    await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
    await openTemplates(page);
    await expect(designPanel(page).getByRole("group", { name: "From your PDF" })).toBeVisible();
    await shoot(page, "original-3-editor-picker");
  });
});
