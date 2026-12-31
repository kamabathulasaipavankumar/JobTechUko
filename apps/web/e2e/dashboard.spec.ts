import {
  urlParam,
  UNDO_WINDOW_MS,
  cardMenu,
  deleteAllResumes,
  downloadedPdfText,
  expect,
  chooseMenuItem,
  field,
  hasCredentials,
  login,
  newResume,
  openSection,
  skipTourIfShown,
  test,
  waitForSaved,
} from "./fixtures";

test.describe("dashboard", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");

  // Start from an empty account (the empty state), and leave it empty.
  test.beforeAll(async ({ browser }) => deleteAllResumes(browser));
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("empty state → create → card with score → rename → duplicate → download with placeholder warning → delete", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const title = `E2E dashboard ${Date.now()}`;

    await test.step("an empty account shows the first-resume state", async () => {
      await login(page);
      await skipTourIfShown(page);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome");
      await expect(page.getByText("Start a new resume or import the one you have.", { exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Let's get your resume ready" })).toBeVisible();
      await expect(page.getByText(/^Pick the start that fits you\./)).toBeVisible();
      // Two equal ways to start, and import beside them.
      const starts = page.getByRole("group", { name: "Start a resume" });
      await expect(starts.getByRole("button", { name: "First resume", exact: true })).toHaveAccessibleDescription("Student or fresher: education and projects first");
      await expect(starts.getByRole("button", { name: "I have work experience", exact: true })).toHaveAccessibleDescription("Your experience first, with a summary at the top");
      await expect(page.getByText("Already have a resume? Import it and we'll keep your wording.", { exact: true })).toBeVisible();
      await expect(page.getByRole("main").getByRole("link", { name: "Import a PDF or DOCX" })).toHaveAttribute("href", "/resume/import");
      // The header: logo link to the dashboard, the usage pill and Jobs in the enabled workspace.
      await expect(page.getByRole("link", { name: "JobTechUko — Dashboard" })).toBeVisible();
      // "AI · N left" in sight and in the accessible name, on desktop and phones.
      const pill = page.getByRole("button", { name: /^AI · \d+ left$/ });
      await expect(pill).toHaveText(/^AI · \d+ left$/);
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(pill).toBeVisible();
      await expect(pill).toHaveText(/^AI · \d+ left$/);
      await page.setViewportSize({ width: 1280, height: 800 });
      await expect(page.getByRole("banner").getByRole("navigation", { name: "Workspace" }).getByRole("link", { name: "Jobs" })).toHaveAttribute("href", "/jobs");
    });

    await test.step("create a resume with a placeholder left in the summary", async () => {
      await newResume(page);
      await field(page, "Full name").fill("Priya Sharma");
      await field(page, "Headline").fill("Final-year B.Tech IT student");
      await openSection(page, "Summary");
      const summary = field(page, "Professional summary");
      await summary.fill("Final-year IT student who built a placement tracker used by [N] students in two seasons.");
      await summary.blur();
      await waitForSaved(page);
    });

    await test.step("the card shows the strength, the page count and the placeholder", async () => {
      await page.getByRole("link", { name: "JobTechUko — Dashboard" }).click();
      await page.waitForURL("**/dashboard");
      const card = page.getByRole("article").filter({ hasText: "Untitled resume" });
      await expect(card).toBeVisible();
      await expect(card.getByText(/^ATS score \d+ out of 100, (Strong|Good|Needs work)\.$/)).toBeAttached();
      await expect(card.getByText("1 placeholder to fill")).toBeVisible();
      await expect(card.getByText("1 page", { exact: true })).toBeVisible();
      await expect(card.getByText("First Step", { exact: true })).toBeVisible();
      await expect(card.getByText(/^Updated (just now|\d+ minutes? ago)$/)).toBeVisible();
      // Recommendations point at the blank.
      await expect(page.getByRole("link", { name: /Fill 1 placeholder/ })).toBeVisible();
    });

    await test.step("rename inline", async () => {
      await chooseMenuItem(cardMenu(page, "Untitled resume"), "Rename");
      const input = page.getByRole("textbox", { name: "Resume title" });
      await expect(input).toBeFocused();
      await input.fill(title);
      await input.press("Enter");
      await expect(page.getByText("Resume renamed")).toBeVisible();
      await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    });

    await test.step("duplicate", async () => {
      await chooseMenuItem(cardMenu(page, title), "Duplicate");
      await expect(page.getByRole("link", { name: `Copy of ${title}`, exact: true })).toBeVisible();
    });

    await test.step("search finds the copy only", async () => {
      await page.getByRole("searchbox", { name: "Search resumes" }).first().fill("Copy of");
      await expect.poll(urlParam(page, "q")).toBe("Copy of");
      await expect(page.getByRole("link", { name: `Copy of ${title}`, exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: title, exact: true })).toBeHidden();
      await page.goto("/dashboard");
    });

    const warning = page.getByRole("alertdialog", { name: "Your resume still contains [N]. Fill it in first?", exact: true });
    await test.step("download warns about the placeholder first", async () => {
      await chooseMenuItem(cardMenu(page, title), "Download PDF");
      await expect(warning).toBeVisible();
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        warning.getByRole("button", { name: "Download anyway", exact: true }).click(),
      ]);
      await expect(warning).toBeHidden();
      await expect(cardMenu(page, title)).toBeFocused();
      const { text, totalPages } = await downloadedPdfText(download, test.info().outputPath("dashboard.pdf"));
      expect(text).toContain("Priya Sharma");
      expect(totalPages).toBe(1);
    });

    await test.step("'Open to fill' opens the editor at the blank", async () => {
      await chooseMenuItem(cardMenu(page, title), "Download PDF");
      await warning.getByRole("button", { name: "Open to fill", exact: true }).click();
      await expect(warning).toBeHidden();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
      await expect(field(page, "Professional summary")).toBeFocused();
      await expect.poll(urlParam(page, "fill")).toBeNull();
      // ...and keeps it: the closing "Open to fill" dialog must not take focus back.
      await page.waitForTimeout(1_000);
      await expect(field(page, "Professional summary")).toBeFocused();
      await page.getByRole("link", { name: "JobTechUko — Dashboard" }).click();
      await page.waitForURL("**/dashboard");
    });

    await test.step("delete asks first, offers Undo, then really deletes", async () => {
      await expect(warning).toBeHidden();
      await expect(page.getByRole("menu", { name: `More actions for ${title}`, exact: true })).toBeHidden();
      await chooseMenuItem(cardMenu(page, `Copy of ${title}`), "Delete");
      const confirm = page.getByRole("alertdialog", { name: `Delete “Copy of ${title}”?`, exact: true });
      await confirm.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(confirm).toBeHidden();
      const copy = page.getByRole("link", { name: `Copy of ${title}`, exact: true });
      await expect(copy).toBeHidden();

      // Undo brings it back.
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(copy).toBeVisible();

      // Delete again and let the Undo window run out: gone after a reload.
      await chooseMenuItem(cardMenu(page, `Copy of ${title}`), "Delete");
      await confirm.getByRole("button", { name: "Delete", exact: true }).click();
      await expect(confirm).toBeHidden();
      await expect(copy).toBeHidden();
      await page.waitForTimeout(UNDO_WINDOW_MS + 1_500);
      await page.reload();
      await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
      await expect(copy).toBeHidden();
    });

    await test.step("no sideways scrolling at 375px", async () => {
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(375);
    });
  });
});
