import type { Page } from "@playwright/test";
import {
  deleteAllResumes,
  expect,
  field,
  hasCredentials,
  login,
  openMode,
  openSection,
  previewPage,
  runAnalysis,
  skipTourIfShown,
  skipWorkspaceTourIfShown,
  test,
  waitForSaved,
  newResume,
} from "./fixtures";

/**
 * The Analysis mode (Step 2.4b, Merge 2), with the fake AI provider through
 * the streaming route: drafts in the preview (accept / decline / undo), the
 * hover highlight and connector, the phone Preview tab from a card's location,
 * and the one-time workspace tour.
 */
const BULLET = "Built a placement tracker for students across two seasons";
const SUGGESTED = `${BULLET} for [N] users.`; // the fake provider's rephrase (no outcome clause since v8), with a blank to fill
const ACCEPTED = `${BULLET} for 40 users.`; // ...filled in by the student

test.describe("analysis mode", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  async function resumeWithBullet(page: Page) {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
    await field(page, "Full name").fill("Asha Verma");
    await field(page, "Headline").fill("Final-year B.Tech IT student");
    await openSection(page, "Projects");
    await page.getByRole("button", { name: "Add project" }).click();
    await field(page, "Project name").fill("PlacementTracker");
    await page.getByRole("button", { name: "Add bullet" }).click();
    await field(page, "Bullet 1").fill(BULLET);
    await field(page, "Bullet 1").blur();
    await waitForSaved(page);
  }

  const bulletCard = (page: Page) => page.getByRole("group", { name: /^Suggested change: Projects · PlacementTracker · bullet 1/ });
  const draftBar = (page: Page) => page.getByRole("region", { name: "Draft changes" });
  const history = (page: Page) => page.getByRole("group", { name: "History" });

  test("drafts: Fix with AI shows the change in the preview first; Decline keeps the resume; Accept applies it; Undo reverts it", async ({ page }) => {
    await test.step("set up and analyze", async () => {
      await resumeWithBullet(page);
      await runAnalysis(page);
    });

    await test.step("the blank must be filled first (numbers only) before Fix with AI or Accept", async () => {
      await expect(bulletCard(page)).toContainText(SUGGESTED);
      await expect(bulletCard(page).getByRole("button", { name: /^Fix with AI/ })).toBeDisabled();
      await expect(bulletCard(page).getByRole("button", { name: /^Accept:/ })).toBeDisabled();
      await bulletCard(page).getByLabel("Fill in [N]").fill("forty");
      await expect(bulletCard(page).getByText("Numbers only")).toBeVisible();
      await expect(bulletCard(page).getByRole("button", { name: /^Fix with AI/ })).toBeDisabled();
      await bulletCard(page).getByLabel("Fill in [N]").fill("40");
      await expect(bulletCard(page).getByText("Numbers only")).toHaveCount(0);
      await expect(bulletCard(page)).toContainText(`Will read: ${ACCEPTED}`);
    });

    await test.step("Fix with AI: the preview shows a draft, the document is unchanged", async () => {
      await bulletCard(page).getByRole("button", { name: /^Fix with AI/ }).click();
      await expect(draftBar(page)).toContainText("1 change in draft");
      await expect(previewPage(page).locator("[data-draft]")).toContainText(ACCEPTED);
      await expect(bulletCard(page).getByText("In the preview", { exact: true })).toBeVisible();
      await expect(history(page).getByRole("button", { name: "Undo" })).toBeEnabled(); // earlier typing only
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 1")).toHaveValue(BULLET);
    });

    await test.step("Hide changes removes the marks; Show changes brings them back", async () => {
      await draftBar(page).getByRole("button", { name: "Hide changes" }).click();
      await expect(page.locator("[data-preview-page][data-show-draft]")).toHaveCount(0);
      await expect(previewPage(page)).toContainText(ACCEPTED); // still the draft's text
      await draftBar(page).getByRole("button", { name: "Show changes" }).click();
      await expect(page.locator("[data-preview-page][data-show-draft]")).toHaveCount(1);
    });

    await test.step("Decline changes: the preview shows the resume as it was", async () => {
      await draftBar(page).getByRole("button", { name: "Decline changes" }).click();
      await expect(draftBar(page)).toHaveCount(0);
      await expect(previewPage(page)).not.toContainText(ACCEPTED);
      await expect(previewPage(page)).toContainText(BULLET);
      await expect(field(page, "Bullet 1")).toHaveValue(BULLET);
    });

    await test.step("Fix with AI again, then Accept changes: the field updates and it saves", async () => {
      await openMode(page, "Analysis");
      await bulletCard(page).getByLabel("Fill in [N]").fill("40");
      await bulletCard(page).getByRole("button", { name: /^Fix with AI/ }).click();
      await draftBar(page).getByRole("button", { name: /^Accept changes/ }).click();
      await expect(draftBar(page)).toHaveCount(0);
      await waitForSaved(page);
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 1")).toHaveValue(ACCEPTED);
    });

    await test.step("Undo reverts the accepted change (form and preview); Redo applies it again", async () => {
      await history(page).getByRole("button", { name: "Undo" }).click();
      await expect(field(page, "Bullet 1")).toHaveValue(BULLET);
      await expect(previewPage(page)).not.toContainText(ACCEPTED);
      await history(page).getByRole("button", { name: "Redo" }).click();
      await expect(field(page, "Bullet 1")).toHaveValue(ACCEPTED);
      await expect(previewPage(page)).toContainText(ACCEPTED);
    });
  });

  test("placeholders and editing: fill a blank and Accept; the text is the student's to edit afterwards (also after reload)", async ({ page }) => {
    const EDITED = `${BULLET} for 35 students and 4 recruiters.`;
    await test.step("set up (with a tech stack and a skill group for the skills suggestion) and analyze", async () => {
      await resumeWithBullet(page);
      await page.getByRole("button", { name: "Add technology" }).click();
      await field(page, "Technology 1").fill("Supabase");
      await field(page, "Technology 1").blur();
      await openSection(page, "Skills");
      await page.getByRole("button", { name: "Add skill group" }).click();
      await field(page, "Category").fill("Languages");
      await field(page, "Skill 1").fill("Java");
      await field(page, "Skill 1").blur();
      await waitForSaved(page);
      await runAnalysis(page);
    });

    await test.step("bullet: Accept stays disabled until the blank is filled; then it applies the filled text", async () => {
      const accept = bulletCard(page).getByRole("button", { name: /^Accept:/ });
      await expect(accept).toBeDisabled();
      await bulletCard(page).getByLabel("Fill in [N]").fill("35");
      await accept.click();
      await expect(page.getByText("Change applied", { exact: true })).toBeVisible();
      await expect(bulletCard(page)).toHaveCount(0); // moved to Fixed
      await page.getByRole("tab", { name: /^Fixed/ }).click();
      await expect(bulletCard(page).getByText("Fixed", { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: /placeholders? to fill/ })).toHaveCount(0);
      await page.getByRole("tab", { name: /^Active/ }).click();
    });

    await test.step("headline: Edit opens the AI's version; the student's own version is what's applied", async () => {
      const headlineCard = page.getByRole("group", { name: /^Suggested change: Basics · headline/ });
      // The no-op "without this part" (it would be the headline as it is) isn't offered.
      await expect(headlineCard.getByRole("button", { name: /^Accept without this part/ })).toHaveCount(0);
      await headlineCard.getByRole("button", { name: /^Edit:/ }).click();
      await headlineCard.getByLabel("Your version").fill("Final-year B.Tech IT student · open to frontend roles");
      await headlineCard.getByRole("button", { name: /^Accept my version/ }).click();
      await expect(previewPage(page)).toContainText("open to frontend roles");
    });

    await test.step("skills: Accept adds the skill", async () => {
      const skillsCard = page.getByRole("group", { name: /^Suggested change: Skills/ });
      await skillsCard.getByRole("button", { name: /^Accept:/ }).click();
      await expect(previewPage(page)).toContainText("Supabase");
      await waitForSaved(page);
    });

    await test.step("Edit mode: every accepted text is a normal, editable field", async () => {
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 1")).toHaveValue(`${BULLET} for 35 users.`);
      await field(page, "Bullet 1").fill(EDITED);
      await field(page, "Bullet 1").blur();
      await openSection(page, "Basics");
      await expect(field(page, "Headline")).toHaveValue("Final-year B.Tech IT student · open to frontend roles");
      await field(page, "Headline").fill("Final-year B.Tech IT student · open to frontend and full-stack roles");
      await field(page, "Headline").blur();
      await openSection(page, "Skills");
      await expect(field(page, "Skill 2")).toHaveValue("Supabase");
      await field(page, "Skill 2").fill("Supabase (Postgres)");
      await field(page, "Skill 2").blur();
      await waitForSaved(page);
    });

    await test.step("reload: the student's edits are there", async () => {
      await page.reload();
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 1")).toHaveValue(EDITED);
      await openSection(page, "Basics");
      await expect(field(page, "Headline")).toHaveValue("Final-year B.Tech IT student · open to frontend and full-stack roles");
      await openSection(page, "Skills");
      await expect(field(page, "Skill 2")).toHaveValue("Supabase (Postgres)");
      await expect(previewPage(page)).toContainText(EDITED);
    });
  });

  test("Accept without this part drops the clause with the blank; a blank typed into the resume is flagged before download", async ({ page }) => {
    await resumeWithBullet(page);
    await runAnalysis(page);

    await test.step("Accept without this part", async () => {
      await bulletCard(page).getByRole("button", { name: /^Accept without this part/ }).click();
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 1")).toHaveValue(`${BULLET}.`);
    });

    await test.step("safety net: a placeholder in the resume shows a chip that jumps to it, and a warning before download", async () => {
      await field(page, "Bullet 1").fill(`${BULLET} for [N] students`);
      await field(page, "Bullet 1").blur();
      await waitForSaved(page);
      const chip = page.getByRole("button", { name: "1 placeholder to fill" });
      await expect(chip).toBeVisible();
      await openSection(page, "Basics");
      await chip.click();
      await expect(field(page, "Bullet 1")).toBeFocused();

      await page.getByRole("button", { name: /^Download/ }).click();
      await page.getByRole("menuitem", { name: /PDF/ }).click();
      const warning = page.getByRole("alertdialog", { name: "Your resume still contains [N]. Fill it in first?" });
      await expect(warning).toBeVisible();
      await warning.getByRole("button", { name: "Fill it in" }).click();
      await expect(warning).toBeHidden();
      await expect(field(page, "Bullet 1")).toBeFocused();

      await field(page, "Bullet 1").fill(`${BULLET} for 120 students`);
      await field(page, "Bullet 1").blur();
      await expect(chip).toHaveCount(0);
    });
  });

  test("hover and focus highlight the exact bullet in the preview, with a connector line", async ({ page }) => {
    await resumeWithBullet(page);
    await runAnalysis(page);
    const mark = previewPage(page).locator("[data-highlight]");

    await test.step("hover: the bullet (not the whole section) is highlighted, in view, with the connector", async () => {
      await bulletCard(page).hover();
      await expect(mark).toHaveCount(1);
      await expect(mark).toHaveAttribute("data-target", /^projects:[^:]+:bullets:0$/);
      await expect(mark).toContainText(BULLET);
      await expect(mark).toBeInViewport();
      await expect(page.locator("[data-preview-connector]")).toBeVisible();
    });

    await test.step("moving away clears it; keyboard focus highlights it too", async () => {
      await page.mouse.move(2, 2);
      await expect(mark).toHaveCount(0);
      await expect(page.locator("[data-preview-connector]")).toHaveCount(0);
      await bulletCard(page).getByRole("button", { name: /^Show in preview/ }).focus();
      await expect(mark).toHaveAttribute("data-target", /^projects:[^:]+:bullets:0$/);
    });
  });

  test("phones: tapping a card's location opens the Preview tab with the target highlighted", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await resumeWithBullet(page);
    await runAnalysis(page);
    await bulletCard(page).getByRole("button", { name: /^Show in preview/ }).click();
    await expect(page.getByRole("tablist", { name: "Workspace" }).getByRole("tab", { name: "Preview" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const mark = previewPage(page).locator("[data-highlight]");
    await expect(mark).toHaveAttribute("data-target", /^projects:[^:]+:bullets:0$/);
    await expect(mark).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });

  test("buffered progress: Cancel works while waiting; when every step arrives at once at the end, it completes normally", async ({ page }) => {
    // Some proxies and browsers hold a streamed response until the end. Recreate that:
    // the real route answers, but the browser only gets the whole body when we release it.
    await resumeWithBullet(page);
    await openMode(page, "Analysis");
    const dialog = page.getByRole("dialog", { name: "Getting AI feedback" });
    const ROUTE = "**/api/resume/*/analysis";

    await test.step("Cancel while nothing has arrived: the dialog closes, no error, nothing sent", async () => {
      await page.route(ROUTE, () => new Promise(() => {})); // held forever, never reaches the server
      await page.getByRole("button", { name: "Get AI feedback" }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText("Sending your resume to the AI (in progress)")).toBeAttached();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
      await expect(page.locator(`[role="alert"]:not(#__next-route-announcer__)`)).toHaveCount(0); // Next.js' route announcer is role=alert too
      await expect(page.getByRole("button", { name: "Get AI feedback" })).toBeEnabled();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });

    await test.step("every step arrives in one burst at the end: the dialog finishes and the result shows", async () => {
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      await page.route(ROUTE, async (route) => {
        const response = await route.fetch(); // the real streaming route (fake provider), read to the end
        const body = await response.text();
        await released;
        await route.fulfill({ response, body });
      });
      await page.getByRole("button", { name: "Get AI feedback" }).click();
      await expect(dialog.getByText("Sending your resume to the AI (in progress)")).toBeAttached();
      await page.waitForTimeout(2_000); // the wait itself is the point: no timeout, no error while held
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeEnabled();
      await expect(page.locator(`[role="alert"]:not(#__next-route-announcer__)`)).toHaveCount(0); // Next.js' route announcer is role=alert too
      release();
      await expect(dialog).toBeHidden({ timeout: 30_000 });
      await expect(page.getByText("AI overview")).toBeVisible();
      await skipWorkspaceTourIfShown(page);
      await expect(bulletCard(page)).toBeVisible();
      await page.unrouteAll({ behavior: "ignoreErrors" });
    });
  });

  test("the workspace tour runs once, after the first AI analysis", async ({ page }) => {
    await resumeWithBullet(page);

    await test.step("first analysis: the tour walks through score, card, Fix with AI, preview and Download", async () => {
      await runAnalysis(page, { tour: "keep" });
      const popover = page.getByRole("dialog", { name: "Your ATS score" });
      await expect(popover).toBeVisible();
      await expect(popover).toContainText("Step 1 of 5");
      for (const title of ["Suggestions, by priority", "Fix with AI", "Check it in the preview", "Download when you're ready"]) {
        await page.getByRole("button", { name: "Next" }).click();
        await expect(page.getByRole("dialog", { name: title })).toBeVisible();
      }
      await page.getByRole("button", { name: "Finish" }).click();
    });

    await test.step("the finish dialog: Keep editing closes it", async () => {
      const done = page.getByRole("dialog", { name: "You're all set" });
      await expect(done).toBeVisible();
      await expect(done.getByRole("button", { name: "Tailor to a job" })).toBeVisible();
      await done.getByRole("button", { name: "Keep editing" }).click();
      await expect(done).toBeHidden();
    });

    await test.step("a later analysis doesn't show it again", async () => {
      await openSection(page, "Basics");
      await field(page, "Headline").fill("Final-year B.Tech IT student and developer");
      await field(page, "Headline").blur();
      await waitForSaved(page);
      await runAnalysis(page, { tour: "keep" });
      await expect(page.getByText(/^Step 1 of \d+$/)).toBeHidden({ timeout: 3_000 });
    });
  });
});
