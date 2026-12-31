import type { Page } from "@playwright/test";
import {
  deleteAllResumes, expect, field, hasCredentials, login, newResume, openSection, previewPage, skipTourIfShown, test,
  waitForSaved,
} from "./fixtures";

/** The Edit mode's section order as shown: the section list, or the "Section" select on narrow panels. */
async function sectionOrder(page: Page): Promise<string[]> {
  const nav = page.getByRole("navigation", { name: "Resume sections" });
  const labels = (await nav.isVisible())
    ? await nav.getByRole("link").allTextContents()
    : await field(page, "Section").locator("option").allTextContents();
  return labels.map((label) => label.trim().split(/[\s(✓]/)[0]!);
}

/**
 * Job switchers P1 (docs/job-switchers.md): "I have work experience" starts with
 * Summary, then Experience, in the Professional template; a new role has no type
 * until the student picks one, and the chosen type survives a reload.
 */
test.describe("job switchers", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.beforeAll(async ({ browser }) => deleteAllResumes(browser));
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("I have work experience → experience first; a new role asks for its type and keeps it", async ({ page }) => {
    test.setTimeout(120_000);
    await login(page);
    await skipTourIfShown(page);
    await newResume(page, "experienced");

    await test.step("Summary, then Experience, in the Professional template", async () => {
      await expect(previewPage(page).first()).toHaveAttribute("data-template", "professional");
      await openSection(page, "Basics");
      expect((await sectionOrder(page)).slice(0, 3)).toEqual(["Basics", "Summary", "Experience"]);
    });

    await test.step("a new role has no type until one is chosen", async () => {
      await field(page, "Full name").fill("Rohan Mehta");
      await openSection(page, "Experience");
      await page.getByRole("button", { name: "Add experience" }).click();
      const type = field(page, "Type of work").last();
      await expect(type).toBeFocused();
      await expect(type).toHaveValue("");
      await expect(type).toHaveAttribute("aria-required", "true");
      await field(page, "Role").last().fill("Software Engineer");
      await field(page, "Organization").last().fill("Example Payments Pvt. Ltd.");
      // Leaving the type empty is an error on that field, and the section isn't saved.
      await expect(page.getByText("Choose an option")).toBeVisible();
      await expect(page.getByText("Complete Experience to save").locator("visible=true")).toBeVisible();
      await type.selectOption("Full-time");
      await expect(page.getByText("Choose an option")).toBeHidden();
      await waitForSaved(page);
    });

    await test.step("the chosen type survives a reload", async () => {
      await page.reload();
      await openSection(page, "Experience");
      const row = page.locator('[data-action="toggle"]').filter({ hasText: "Software Engineer" });
      if ((await row.getAttribute("aria-expanded")) === "false") await row.click();
      await expect(field(page, "Type of work").last()).toHaveValue("full_time");
    });
  });

  test("the first-resume start stays education first", async ({ page }) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page, "first");
    await expect(previewPage(page).first()).toHaveAttribute("data-template", "first-step");
    await openSection(page, "Basics");
    expect((await sectionOrder(page)).slice(0, 3)).toEqual(["Basics", "Summary", "Education"]);
  });
});
