import type { Page } from "@playwright/test";
import {
  deleteAllResumes,
  designPanel,
  expect,
  hasCredentials,
  login,
  openTemplates,
  seedTailorResume,
  skipTourIfShown,
  test,
  waitForSaved,
} from "./fixtures";

/**
 * Review screenshots of Templates & settings → Style → Advanced layout at 1280
 * and 375 px: the group's top (header and section-title options) and its end
 * (entries, skills), with a few options changed so the preview shows them.
 * Also checks that nothing scrolls sideways at 375 px (page or panel). Part of
 * the "screens" project, like tailor.screens.spec.ts; runs only with
 * SCREENSHOTS_DIR set:
 *   SCREENSHOTS_DIR=test-results/screens pnpm exec playwright test --project=screens
 */
const DIR = process.env.SCREENSHOTS_DIR;

test.describe("advanced layout screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Set SCREENSHOTS_DIR (and the e2e credentials) to take review screenshots.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  async function noSideScroll(page: Page) {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "the page doesn't scroll sideways").toBeLessThanOrEqual(0);
    const scrollers = await designPanel(page).evaluate((panel) =>
      [panel, ...panel.querySelectorAll<HTMLElement>("*")].filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== "visible" && getComputedStyle(el).overflowX !== "clip").length,
    );
    expect(scrollers, "nothing in the panel scrolls sideways").toBe(0);
  }

  test("Advanced layout at 1280 and 375", async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);
    await seedTailorResume(page);

    const sheet = designPanel(page);
    await openTemplates(page);
    await sheet.getByRole("tab", { name: "Style" }).click();
    await sheet.getByRole("button", { name: "Advanced layout" }).click();
    const advanced = sheet.getByRole("region", { name: "Advanced layout" });
    await advanced.getByRole("group", { name: "Letters", exact: true }).locator("label").filter({ hasText: /^Title Case$/ }).click();
    await advanced.getByRole("group", { name: "Skills", exact: true }).locator("label").filter({ hasText: /^One list$/ }).click();
    await advanced.getByLabel("Title for Skills").fill("Technical Skills");
    await advanced.getByLabel("Title for Skills").blur();
    await waitForSaved(page);

    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 1280 ? 900 : 812 });
      await page.waitForTimeout(400); // layout + preview scale settle
      await sheet.getByRole("button", { name: "Advanced layout" }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${DIR}/layout-1-top-${width}.png` });
      await advanced.getByRole("group", { name: "Skills", exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${DIR}/layout-2-entries-${width}.png` });
      if (width === 375) await noSideScroll(page);
    }
  });
});
