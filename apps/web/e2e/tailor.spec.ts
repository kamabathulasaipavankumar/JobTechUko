import { checkTailoringDialog } from "./save-dialog";
import {
  expectUrl,
  TAILOR_JD,
  TAILOR_RESUME,
  deleteAllResumes,
  expect,
  field,
  hasCredentials,
  login,
  openMode,
  openSection,
  resumeCard,
  seedTailorResume,
  skipTourIfShown,
  waitForSaved,
  test,
} from "./fixtures";

/**
 * Tailoring (Step 2.5) in the editor's Tailoring mode, with the fake provider,
 * through both streaming routes: paste a JD, check the match (You have /
 * Missing, nothing added for the student), tailor, accept two changes (the
 * preview shows the tailored copy, Edit says the base is being edited, a
 * reload keeps them, leaving asks first), save a NEW resume, see it on the
 * dashboard as "Tailored for …", and the base resume is unchanged.
 */
test.describe("tailoring", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("paste a JD → match → accept 2 → save a new resume; the base is unchanged", async ({ page }, info) => {
    test.setTimeout(180_000);
    let baseId = "";
    // A reload with accepted, unsaved changes asks the browser first: accept it.
    page.on("dialog", (dialog) => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()));

    await test.step("a base resume", async () => {
      await login(page);
      await skipTourIfShown(page);
      baseId = await seedTailorResume(page);
    });

    await test.step("Tailor to job opens the Tailoring mode", async () => {
      await page.getByRole("button", { name: "Tailor to job" }).locator("visible=true").click();
      // Only Tailoring's params: Edit's ?section= (the seed left Projects open) is dropped.
      await expectUrl(page, `/resume/${baseId}`, { view: "tailoring", section: null, job: null });
      await expect(page.getByRole("tab", { name: "Tailoring", exact: true }).locator("visible=true")).toHaveAttribute("aria-selected", "true");
      await expect(page.getByRole("heading", { level: 2, name: "Tailor this resume to a job" })).toBeVisible();
    });

    await test.step("the old Tailor page sends you here", async () => {
      await page.goto(`/resume/${baseId}/tailor`);
      await expectUrl(page, `/resume/${baseId}`, { view: "tailoring", section: null, job: null });
      await expect(page.getByRole("heading", { level: 2, name: "Tailor this resume to a job" })).toBeVisible();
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
      await expect(page.getByRole("heading", { level: 2, name: "Job match" })).toBeFocused({ timeout: 30_000 });
      await expect(page.getByText("Frontend Developer at Example Tech")).toBeVisible();
      // The job description folds away once matched.
      await expect(page.getByRole("button", { name: "Edit job description" })).toHaveAttribute("aria-expanded", "false");
      const have = page.getByRole("list", { name: /^You have/ });
      const missing = page.getByRole("list", { name: /^Missing/ });
      await expect(have).toContainText("React");
      await expect(missing).toContainText("TypeScript");
      await expect(missing).toContainText("Redux");
      await expect(page.getByText(/We never add a skill for you/)).toBeVisible();
      await expect(page.getByText("Also mentioned (not scored)", { exact: true })).toBeVisible();
    });

    const status = page.getByRole("status").filter({ hasText: "Match with this job" });
    const summary = page.getByRole("group", { name: "Suggested change: Summary" });
    const bullet = page.getByRole("group", { name: `Suggested change: Projects · ${TAILOR_RESUME.project} · bullet 2` });
    const save = page.getByRole("button", { name: "Save as new resume" });

    await test.step("tailor (1 tailoring) and accept two changes; the match goes up", async () => {
      await page.getByRole("button", { name: "Tailor my resume" }).click();
      await expect(page.getByRole("heading", { level: 2, name: "Suggested changes" })).toBeFocused({ timeout: 30_000 });
      await expect(save).toBeDisabled();
      await expect(status).toContainText("(no change yet)");

      // Names REST APIs (only in a project bullet so far) in the summary: an honest gain.
      await expect(summary).toContainText("Has worked with REST APIs");
      await summary.getByRole("button", { name: "Accept: Summary" }).click();
      await expect(summary.getByText("Accepted")).toBeVisible();
      // The live region reads naturally: "Match with this job: 65 to 69, up 4".
      await expect(status).toContainText(/\d+ to \d+, up \d+/);

      await expect(bullet).toContainText("Built the event pages in React and JavaScript");
      await bullet.getByRole("button", { name: /^Accept: / }).click();
      await expect(bullet.getByText("Accepted")).toBeVisible();

      await expect(status).toContainText(/up \d+/);
      await expect(save).toBeEnabled();
      // What shows at this width (phones get the short "2 changes · 58→63").
      await expect(page.locator("[data-save-bar] p")).toHaveText(/^2 changes · match \d+ → \d+/, { useInnerText: true });
    });

    await test.step("the preview shows the tailored copy; the base is untouched", async () => {
      const preview = page.getByRole("region", { name: "Resume preview" });
      await expect(page.getByRole("region", { name: "Tailored copy" })).toBeVisible();
      await expect(preview).toContainText("Has worked with REST APIs");
      await expect(preview).toContainText("Built the event pages in React and JavaScript");

      await openMode(page, "Edit");
      await expect(page.getByRole("note").filter({ hasText: "You're editing your base resume." })).toContainText(
        "2 tailoring changes are waiting in Tailoring.",
      );
      await expect(page.getByRole("region", { name: "Tailored copy" })).toBeHidden();
      await expect(preview).not.toContainText("Has worked with REST APIs");
      await openSection(page, "Summary");
      await expect(field(page, "Professional summary")).toHaveValue(TAILOR_RESUME.summary);
      await page.getByRole("button", { name: "Back to Tailoring" }).click();
      await expect(summary.getByText("Accepted")).toBeVisible();
    });

    await test.step("a reload keeps the accepted changes", async () => {
      await page.reload();
      await expect(summary.getByText("Accepted")).toBeVisible({ timeout: 15_000 });
      await expect(bullet.getByText("Accepted")).toBeVisible();
      await expect(save).toBeEnabled();
    });

    await test.step("leaving with unsaved changes asks first", async () => {
      await page.getByRole("link", { name: "Back to dashboard" }).click();
      const leave = page.getByRole("alertdialog", { name: "Leave without saving?" });
      await expect(leave).toContainText("You've accepted 2 changes");
      await leave.getByRole("button", { name: "Keep tailoring" }).click();
      await expect(leave).toBeHidden();
      await expectUrl(page, `/resume/${baseId}`, { view: "tailoring" });
    });

    let copyId = "";
    await test.step("save a NEW resume linked to the base", async () => {
      await save.click();
      const dialog = page.getByRole("dialog", { name: "Save as a new resume?" });
      await expect(dialog.getByText("Summary rewritten for this job")).toBeVisible();
      await checkTailoringDialog(page, info);
      await dialog.getByText("Show all", { exact: true }).click();
      await expect(dialog.getByText("“REST APIs” now in your summary")).toBeVisible();
      await expect(dialog.getByText("1 bullet reworded")).toBeVisible();
      await expect(dialog.getByText("Asha's resume — Frontend Developer @ Example Tech")).toBeVisible();
      await dialog.getByRole("button", { name: "Save tailored resume" }).click();
      await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
      copyId = /\/resume\/([0-9a-f-]{36})/.exec(page.url())![1]!;
      await openSection(page, "Summary");
      await expect(field(page, "Professional summary")).toHaveValue(/Has worked with REST APIs/);
    });

    await test.step("the copy's Tailoring shows its job and the match", async () => {
      await openMode(page, "Tailoring");
      await expect(page.getByRole("heading", { level: 2, name: "Tailored for Frontend Developer at Example Tech" })).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: "Match with this job" })).toContainText(/up \d+/);
      await expect(page.getByRole("link", { name: "Re-tailor for this job" })).toHaveAttribute(
        "href",
        new RegExp(`^/resume/${baseId}\\?view=tailoring&job=[0-9a-f-]{36}$`),
      );
    });

    await test.step("the dashboard shows the tailored copy", async () => {
      await page.goto("/dashboard");
      await skipTourIfShown(page);
      const title = "Asha's resume — Frontend Developer @ Example Tech";
      const expectTailoredCard = async () => {
        const card = resumeCard(page, title);
        await expect(card).toHaveCount(1);
        await expect(card.getByRole("link", { name: title, exact: true })).toBeVisible();
        // The chip names the company; the role is on the line under it.
        await expect(card.getByText("Tailored for Example Tech", { exact: true })).toBeVisible();
        await expect(card.getByText(/^Job match \d+ \(up from \d+\)$/)).toBeVisible();
        await expect(card.getByText(/^From /)).toBeVisible();
      };
      await expectTailoredCard();

      await page.getByRole("combobox").filter({ hasText: "All resumes" }).selectOption("tailored");
      await page.waitForURL((url) => url.searchParams.get("kind") === "tailored");
      await expectTailoredCard();
      await expect(page.getByRole("article")).toHaveCount(1);
    });

    await test.step("the base resume is unchanged, and its tailoring was cleared", async () => {
      expect(copyId).not.toBe(baseId);
      await page.goto(`/resume/${baseId}?view=edit`);
      await expect(field(page, "Headline")).toHaveValue(TAILOR_RESUME.headline);
      await expect(page.getByRole("note").filter({ hasText: "You're editing your base resume." })).toHaveCount(0);
      await openSection(page, "Summary");
      await expect(field(page, "Professional summary")).toHaveValue(TAILOR_RESUME.summary);
      await openSection(page, "Projects");
      await expect(field(page, "Bullet 2")).toHaveValue(TAILOR_RESUME.bullets[1]!);
    });
    await test.step("an inline change persists only on the saved copy", async () => {
      await page.goto(`/resume/${copyId}?view=edit`);
      await page.getByRole("switch", {name:"Edit on the page"}).click();
      const project = page.locator('[data-find^="projects:"][data-find$=":name"]').first();
      await project.click();
      const input = page.locator("[data-inline-input]");
      await input.fill("Copy only project");
      await input.press("Enter");
      const bullet = page.locator('[data-find^="projects:"][data-find$=":bullets:1"]').first();
      await bullet.click();
      await input.fill("Edited on the tailored copy");
      await input.press("Escape");
      await waitForSaved(page);
      await page.reload();
      await expect(project).toHaveText("Copy only project");
      await expect(bullet).toHaveText("Edited on the tailored copy");
      await page.goto(`/resume/${baseId}?view=edit`);
      await expect(project).toHaveText(TAILOR_RESUME.project);
      await expect(bullet).toHaveText(TAILOR_RESUME.bullets[1]!);
    });
  });
  test("I know this: a Missing skill added by the student; the base changes only when asked", async ({ page }, info) => {
    test.setTimeout(120_000);
    let baseId = "";
    page.on("dialog", (dialog) => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()));
    const preview = page.getByRole("region", { name: "Resume preview" });
    const status = page.getByRole("status").filter({ hasText: "Match with this job" });
    const have = page.getByRole("list", { name: /^You have/ });
    const missing = page.getByRole("list", { name: /^Missing/ });

    await test.step("a base resume and its match", async () => {
      await login(page);
      await skipTourIfShown(page);
      baseId = await seedTailorResume(page);
      await page.goto(`/resume/${baseId}?view=tailoring`);
      await field(page, "Job description").fill(TAILOR_JD);
      await page.getByRole("button", { name: "Check my match" }).click();
      await expect(page.getByRole("heading", { level: 2, name: "Job match" })).toBeFocused({ timeout: 30_000 });
      await expect(missing).toContainText("TypeScript");
    });

    await test.step("a Nice-to-have item opens the dialog too; Cancel adds nothing", async () => {
      const nice = page.getByRole("list", { name: /^Nice to have/ });
      await nice.getByRole("button", { name: "I know this: Jest" }).click();
      const dialog = page.getByRole("dialog", { name: "I know Jest" });
      await expect(dialog.getByText("Only add skills you can answer interview questions about.")).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await expect(nice.getByRole("button", { name: "I know this: Jest" })).toBeFocused();
      await expect(page.getByRole("heading", { level: 2, name: "Added by you" })).toBeHidden();
    });

    await test.step("drafts at 375px: none for Skills only; a draft fills the line and Add waits for its [placeholder]", async () => {
      const size = page.viewportSize();
      await page.setViewportSize({ width: 375, height: 800 });
      const nice = page.getByRole("list", { name: /^Nice to have/ });
      await nice.getByRole("button", { name: "I know this: Jest" }).click();
      const dialog = page.getByRole("dialog", { name: "I know Jest" });
      const drafts = dialog.getByRole("group", { name: /Start from a draft/ });
      await expect(drafts).toHaveCount(0);

      await dialog.getByLabel("Where did you use it?").selectOption({ label: `Project: ${TAILOR_RESUME.project}` });
      const chips = drafts.getByRole("button");
      await expect(chips.first()).toBeVisible();
      await checkTailoringDialog(page, info, "drafts");
      expect(await chips.count()).toBeGreaterThanOrEqual(2);
      for (const chip of await chips.all()) {
        expect((await chip.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await expect(chip).toContainText("Jest");
        // The line goes under that project: never its name again.
        await expect(chip).not.toContainText(TAILOR_RESUME.project);
      }
      // Nothing wider than the phone.
      expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

      const text = (await chips.first().textContent())!;
      await chips.first().click();
      const line = dialog.getByLabel("What did you do with it?");
      await expect(line).toHaveValue(text);
      await expect(line).toBeFocused();
      const add = dialog.getByRole("button", { name: "Add Jest" });
      await expect(add).toBeDisabled();
      // Typing replaces the selected placeholder.
      await page.keyboard.type("the event sign-up form");
      await expect(line).toHaveValue(text.replace(/\[[^\]]+\]/, "the event sign-up form"));
      await expect(add).toBeEnabled();

      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      if (size) await page.setViewportSize(size);
    });

    await test.step("Familiar, Skills only: in its group as \"(basic)\", Added by you, the match goes up, the base is unchanged", async () => {
      await missing.getByRole("button", { name: "I know this: TypeScript" }).click();
      const dialog = page.getByRole("dialog", { name: "I know TypeScript" });
      await expect(dialog.getByText("Only add skills you can answer interview questions about.")).toBeVisible();
      await expect(dialog.getByRole("radio", { name: /^Familiar/ })).toBeChecked();
      await expect(dialog.getByRole("checkbox", { name: /Mark as basic knowledge/ })).toBeChecked();
      await expect(dialog.getByLabel("Where did you use it?")).toHaveValue("");
      await expect(dialog.getByRole("checkbox", { name: "Also add to my base resume" })).not.toBeChecked();
      await dialog.getByRole("button", { name: "Add TypeScript" }).click();
      await expect(dialog).toBeHidden();

      await expect(have).toContainText("TypeScript");
      await expect(have.getByText("Added by you")).toBeVisible();
      await expect(page.getByRole("heading", { level: 2, name: "Added by you" })).toBeVisible();
      await expect(status).toContainText(/\d+ to \d+, up \d+/);
      // Into the group that fits it (never a "Familiar" group), marked basic.
      await expect(preview).toContainText("TypeScript (basic)");
      await expect(preview).not.toContainText("Familiar");
      await expect(page.getByRole("button", { name: "Save as new resume" })).toBeEnabled();

      // The base: Edit shows it without the skill.
      await openMode(page, "Edit");
      await expect(preview).not.toContainText("TypeScript");
      await openMode(page, "Tailoring");
    });

    await test.step("with Also add to my base resume: the base gets it too (one undo step)", async () => {
      await missing.getByRole("button", { name: "I know this: Redux" }).click();
      const dialog = page.getByRole("dialog", { name: "I know Redux" });
      await dialog.getByRole("radio", { name: /^Working knowledge/ }).check();
      await expect(dialog.getByRole("checkbox", { name: /Mark as basic knowledge/ })).not.toBeChecked();
      await dialog.getByRole("checkbox", { name: "Also add to my base resume" }).check();
      await dialog.getByRole("button", { name: "Add Redux" }).click();
      await expect(page.getByText("Added to your base resume")).toBeVisible();
      await openMode(page, "Edit");
      await expect(preview).toContainText("Redux");
      await expect(preview).not.toContainText("TypeScript");
    });
  });
});
