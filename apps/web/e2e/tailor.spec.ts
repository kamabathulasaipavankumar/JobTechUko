import {
  TAILOR_JD,
  TAILOR_RESUME,
  deleteAllResumes,
  expect,
  field,
  hasCredentials,
  login,
  openSection,
  resumeCard,
  seedTailorResume,
  skipTourIfShown,
  test,
} from "./fixtures";

/**
 * Tailoring (Step 2.5) with the fake provider, through both streaming routes:
 * paste a JD, check the match (You have / Missing, nothing added for the
 * student), tailor, accept two changes, save a NEW resume, see it on the
 * dashboard as "Tailored for …", and the base resume is unchanged.
 */
test.describe("tailoring", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("paste a JD → match → accept 2 → save a new resume; the base is unchanged", async ({ page }) => {
    test.setTimeout(180_000);
    let baseId = "";

    await test.step("a base resume", async () => {
      await login(page);
      await skipTourIfShown(page);
      baseId = await seedTailorResume(page);
    });

    await test.step("Tailor to job saves and opens the Tailor page", async () => {
      await page.getByRole("button", { name: "Tailor to job" }).locator("visible=true").click();
      await page.waitForURL(`**/resume/${baseId}/tailor`);
      await expect(page.getByRole("heading", { level: 1, name: "Tailor to a job" })).toBeVisible();
      await expect(page.getByRole("button", { name: /^Match/ })).toHaveAttribute("aria-current", "step");
    });

    await test.step("a short JD is refused before any AI call", async () => {
      await field(page, "Job description").fill("Frontend Developer. React.");
      await page.getByRole("button", { name: "Check my match" }).click();
      await expect(page.getByText(/That looks too short to be a job description/)).toBeVisible();
      await expect(field(page, "Job description")).toBeFocused();
    });

    await test.step("check the match (free)", async () => {
      await field(page, "Job description").fill(TAILOR_JD);
      await field(page, "Job title (optional)").fill("Frontend Developer");
      await field(page, "Company (optional)").fill("Example Tech");
      await page.getByRole("button", { name: "Check my match" }).click();
      const have = page.getByRole("list", { name: /^You have/ });
      const missing = page.getByRole("list", { name: /^Missing/ });
      await expect(have).toContainText("React");
      await expect(missing).toContainText("TypeScript");
      await expect(missing).toContainText("Redux");
      await expect(page.getByText(/We never add a skill for you/)).toBeVisible();
      await expect(page.getByText(/Soft skills \(not scored\)/)).toBeVisible();
    });

    await test.step("tailor (1 tailoring) and accept two changes; the match goes up", async () => {
      await page.getByRole("button", { name: "Tailor my resume" }).click();
      await expect(page.getByRole("heading", { level: 2, name: "Review the changes" })).toBeFocused({ timeout: 30_000 });
      await expect(page.getByRole("button", { name: "Continue to save" })).toBeDisabled();

      const status = page.getByRole("status").filter({ hasText: "Match with this job" });
      await expect(status).toContainText("(no change yet)");

      // Names REST APIs (only in a project bullet so far) in the summary: an honest gain.
      const summary = page.getByRole("group", { name: "Suggested change: Summary" });
      await expect(summary).toContainText("Has worked with REST APIs");
      await summary.getByRole("button", { name: "Accept: Summary" }).click();
      await expect(summary.getByText("Accepted")).toBeVisible();
      // The live region reads naturally: "Match with this job: 65 to 69, up 4".
      await expect(status).toContainText(/\d+ to \d+, up \d+/);

      const bullet = page.getByRole("group", { name: `Suggested change: Projects · ${TAILOR_RESUME.project} · bullet 2` });
      await expect(bullet).toContainText("Built the event pages in React and JavaScript");
      await bullet.getByRole("button", { name: /^Accept: / }).click();
      await expect(bullet.getByText("Accepted")).toBeVisible();

      await expect(status).toContainText(/up \d+/);
      await page.getByRole("button", { name: "Continue to save" }).click();
    });

    let copyId = "";
    await test.step("save a NEW resume linked to the base", async () => {
      await expect(page.getByRole("heading", { level: 2, name: "Save your tailored resume" })).toBeFocused();
      await expect(page.getByText("Summary rewritten for this job")).toBeVisible();
      await expect(page.getByText("“REST APIs” now in your summary")).toBeVisible();
      await expect(page.getByText("1 bullet reworded")).toBeVisible();
      await expect(page.getByText("Asha's resume — Frontend Developer @ Example Tech")).toBeVisible();
      await page.getByRole("button", { name: "Save tailored resume" }).click();
      await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
      copyId = /\/resume\/([0-9a-f-]{36})/.exec(page.url())![1]!;
      await openSection(page, "Summary");
      await expect(field(page, "Professional summary")).toHaveValue(/Has worked with REST APIs/);
    });

    await test.step("the dashboard shows the tailored copy", async () => {
      await page.goto("/dashboard");
      await skipTourIfShown(page);
      const title = "Asha's resume — Frontend Developer @ Example Tech";
      const expectTailoredCard = async () => {
        const card = resumeCard(page, title);
        await expect(card).toHaveCount(1);
        await expect(card.getByRole("link", { name: title, exact: true })).toBeVisible();
        // The chip names the job's role; the company is on the line under it.
        await expect(card.getByText("Tailored for Frontend Developer", { exact: true })).toBeVisible();
        await expect(card.getByText("at Example Tech", { exact: true })).toBeVisible();
        await expect(card.getByText(/^Match \d+ \(up from \d+\)$/)).toBeVisible();
        await expect(card.getByText(/^From /)).toBeVisible();
      };
      await expectTailoredCard();

      await page.getByRole("combobox").filter({ hasText: "All resumes" }).selectOption("tailored");
      await page.waitForURL(/kind=tailored/);
      await expectTailoredCard();
      await expect(page.getByRole("article")).toHaveCount(1);
    });

    await test.step("the base resume is unchanged", async () => {
      expect(copyId).not.toBe(baseId);
      await page.goto(`/resume/${baseId}?view=edit`);
      await expect(field(page, "Headline")).toHaveValue(TAILOR_RESUME.headline);
      await openSection(page, "Summary");
      await expect(field(page, "Professional summary")).toHaveValue(TAILOR_RESUME.summary);
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 2")).toHaveValue(TAILOR_RESUME.bullets[1]!);
    });
  });
});
