import {
  chooseTemplate,
  credentials,
  downloadedPdfText,
  expect,
  expectNotFound,
  expectStreamedNotFound,
  field,
  hasCredentials,
  login,
  previewPage,
  skipTourIfShown,
  test,
  waitForSaved,
} from "./fixtures";

/**
 * Main Phase-1 flow against a dedicated, confirmed test account
 * (E2E_EMAIL / E2E_PASSWORD in apps/web/.env.test.local).
 * Every test also fails on console errors or page crashes (see fixtures.ts).
 */

test.describe("public pages", () => {
  test("landing, sign-up validation and 404 render without errors", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("resume that");

    await page.goto("/signup");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("This field is required").or(page.getByText("Enter your full name"))).toBeVisible();

    // DPDP consent: the unticked checkbox blocks sign-up (no account is created).
    await page.getByLabel("Full name").fill("Consent Check");
    await page.getByLabel("Email").fill("consent-check@example.test");
    await page.getByLabel("Password", { exact: true }).fill("a-long-password-1");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Please agree to the Privacy Policy and Terms to continue")).toBeVisible();
    await expect(page.getByLabel(/I agree to the/)).toHaveAttribute("aria-invalid", "true");

    await page.goto("/privacy");
    await expect(page.getByRole("heading", { level: 1, name: "Privacy policy" })).toBeVisible();

    await expectNotFound(page, "/definitely-not-a-page");
    await expect(page.getByText("We couldn't find that page")).toBeVisible();
  });
});

test.describe("signed-in main flow", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");

  // The account is dedicated to E2E: remove everything it owns afterwards.
  test.afterAll(async ({ browser }) => {
    if (!hasCredentials) return;
    const page = await browser.newPage({ baseURL: "http://localhost:3100" }); // hooks at worker scope have no baseURL fixture
    await login(page);
    await skipTourIfShown(page);
    for (let i = 0; i < 20; i++) {
      const menu = page.getByRole("button", { name: /^Actions for / }).first();
      if (!(await menu.isVisible({ timeout: 2_000 }).catch(() => false))) break;
      await menu.click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
    }
    await page.close();
  });

  test("consent is recorded once, usage shows the plan, AI health page is owner-only", async ({ page }) => {
    await test.step("log in (accepting the privacy prompt if this account hasn't yet)", async () => {
      await login(page);
      await skipTourIfShown(page);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome");
    });

    await test.step("consent is stored: no prompt after a reload", async () => {
      await page.reload();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome");
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
    });

    await test.step("usage popover: monthly and daily allowances, keyboard accessible", async () => {
      const trigger = page.getByRole("button", { name: "AI usage" });
      await trigger.focus();
      await page.keyboard.press("Enter");
      // The e2e account is on the internal test plan (high limits), so check the format, not Free's numbers.
      const popover = page.getByRole("dialog", { name: / plan$/ });
      await expect(popover).toBeVisible();
      for (const label of ["Tailorings", "AI analyses", "Cover letters", "Imports"]) {
        await expect(popover.getByText(label, { exact: true })).toBeVisible();
      }
      await expect(popover.getByText(/^\d+\/\d+ this month/).first()).toBeVisible();
      await expect(popover.getByText(/^\d+\/\d+ today/)).toBeVisible();
      await expect(popover.getByText(/Monthly limits reset on 1 /)).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popover).toBeHidden();
      await expect(trigger).toBeFocused();
    });

    await test.step("the AI health page is not found for accounts not on the allow-list", async () => {
      await expectStreamedNotFound(page, "/account/ai-health", "AI health check");
    });
  });

  test("AI analysis (fake provider): accept a change, keep typing, reload, stale suggestion", async ({ page }) => {
    const BULLET = "Built a placement tracker for students across two seasons";
    const ACCEPTED = `${BULLET}, improving results by [X]%.`; // the fake provider's rephrase
    const nav = () => page.getByRole("navigation", { name: "Resume sections" });

    await test.step("create a resume with a headline and a project bullet", async () => {
      await login(page);
      await skipTourIfShown(page);
      await page.locator('[data-tour="new-resume"]').click();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
      await field(page, "Full name").fill("Priya Sharma");
      await field(page, "Headline").fill("Final-year B.Tech IT student");
      await nav().getByRole("link", { name: /^Projects/ }).click();
      await page.getByRole("button", { name: "Add project" }).click();
      await field(page, "Project name").fill("PlacementTracker");
      await page.getByRole("button", { name: "Add bullet" }).click();
      await field(page, "Bullet 1").fill(BULLET);
      await field(page, "Bullet 1").blur();
      await waitForSaved(page);
    });

    await test.step("the free ATS score is shown and opens the Analysis view", async () => {
      await page.getByRole("button", { name: /^ATS score \d+ out of 100/ }).click();
      await expect(page.getByRole("heading", { name: "ATS score" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "How to improve" })).toBeVisible();
    });

    await test.step("get AI feedback (fake provider through the real quota path)", async () => {
      await page.getByRole("button", { name: "Get AI feedback" }).click();
      await expect(page.getByRole("heading", { name: /^Suggested changes/ })).toBeVisible({ timeout: 30_000 });
    });

    const bulletCard = page.getByRole("group", { name: /^Suggested change: Projects · PlacementTracker · bullet 1/ });
    const headlineCard = page.getByRole("group", { name: "Suggested change: Basics · headline" });

    await test.step("accept the bullet change: the form shows the new text at once", async () => {
      await bulletCard.getByRole("button", { name: /^Accept/ }).click();
      await expect(page.getByText("Change applied", { exact: true })).toBeVisible(); // the toast (the live region says "Change applied.")
      await expect(bulletCard.getByText("Applied")).toBeVisible();
      await expect(field(page, "Bullet 1")).toHaveValue(ACCEPTED);
    });

    await test.step("typing elsewhere in the same section keeps the accepted text", async () => {
      await field(page, "Project name").fill("PlacementTracker Pro");
      await field(page, "Project name").blur();
      await waitForSaved(page);
      await expect(field(page, "Bullet 1")).toHaveValue(ACCEPTED);
    });

    await test.step("a suggestion whose text changed is marked stale and can't be applied", async () => {
      await nav().getByRole("link", { name: /^Basics/ }).click();
      await field(page, "Headline").fill("Final-year B.Tech IT student and developer");
      await field(page, "Headline").blur();
      await waitForSaved(page);
      await expect(headlineCard.getByText("This part changed since the suggestion.")).toBeVisible();
      await expect(headlineCard.getByRole("button", { name: /^Accept/ })).toBeDisabled();
      // Decline it with the keyboard.
      await headlineCard.getByRole("button", { name: /^Decline suggestion/ }).focus();
      await page.keyboard.press("Enter");
      await expect(headlineCard).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Show declined (1)" })).toBeVisible();
    });

    await test.step("reload: the accepted change persisted; the analysis shows again without a new call", async () => {
      await page.reload();
      await expect(page.getByRole("heading", { name: /^Suggested changes/ })).toBeVisible();
      // Content changed since the analysis, so it's marked outdated (re-analysis is the user's choice).
      await expect(page.getByText("Outdated")).toBeVisible();
      await expect(page.getByRole("button", { name: "Get AI feedback" })).toHaveCount(0);
      await nav().getByRole("link", { name: /^Projects/ }).click();
      await expect(field(page, "Bullet 1")).toHaveValue(ACCEPTED);
      await expect(field(page, "Project name")).toHaveValue("PlacementTracker Pro");
    });
  });

  test("create, edit, persist, preview, rename, duplicate and delete a resume", async ({ page }) => {
    const title = `E2E ${Date.now()}`;

    await test.step("log in and open the dashboard", async () => {
      expect(credentials.email).toContain("@");
      await login(page);
      await skipTourIfShown(page);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Welcome");
    });

    await test.step("create a resume", async () => {
      await page.locator('[data-tour="new-resume"]').click();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
      await expect(page.getByRole("heading", { level: 2, name: "Basics" })).toBeVisible();
    });

    await test.step("fill Basics (phone gets +91)", async () => {
      await field(page, "Full name").fill("Priya Sharma");
      await field(page, "Headline").fill("Final-year B.Tech IT student");
      const phone = field(page, "Phone");
      await phone.fill("98765 43210");
      await phone.blur();
      await expect(phone).toHaveValue("+919876543210");
      await waitForSaved(page);
    });

    await test.step("add one Education entry", async () => {
      await page.getByRole("navigation", { name: "Resume sections" }).getByRole("link", { name: /^Education/ }).click();
      await page.getByRole("button", { name: "Add education" }).click();
      await field(page, "College / institution").fill("VIT Vellore");
      await field(page, "Degree").fill("B.Tech");
      await field(page, "Field of study").fill("Information Technology");
      await field(page, "Score").selectOption("cgpa");
      await field(page, "CGPA").fill("8.6");
      await field(page, "CGPA").blur();
      await waitForSaved(page);
    });

    await test.step("add one Project (Enter adds the next tech)", async () => {
      await page.getByRole("navigation", { name: "Resume sections" }).getByRole("link", { name: /^Projects/ }).click();
      await page.getByRole("button", { name: "Add project" }).click();
      await field(page, "Project name").fill("PlacementTracker");
      await page.getByRole("button", { name: "Add technology" }).click();
      await field(page, "Technology 1").fill("Next.js");
      await field(page, "Technology 1").press("Enter");
      await field(page, "Technology 2").fill("Supabase");
      await page.getByRole("button", { name: "Add bullet" }).click();
      await field(page, "Bullet 1").fill("Used by 300+ students in two placement seasons");
      await field(page, "Bullet 1").blur();
      await waitForSaved(page);
    });

    await test.step("switch template: the preview updates at once and it autosaves", async () => {
      await expect(previewPage(page)).toHaveAttribute("data-template", "classic");
      await chooseTemplate(page, "Modern");
      await expect(previewPage(page)).toHaveAttribute("data-template", "modern");
      await waitForSaved(page);
    });

    await test.step("reload: everything persisted", async () => {
      await page.reload();
      // The URL keeps ?section=projects, so the editor correctly reopens Projects.
      await expect(page.getByRole("heading", { level: 2, name: "Projects" })).toBeVisible();
      await page.getByRole("navigation", { name: "Resume sections" }).getByRole("link", { name: /^Basics/ }).click();
      await expect(field(page, "Full name")).toHaveValue("Priya Sharma");
      await expect(field(page, "Phone")).toHaveValue("+919876543210");
      await page.getByRole("navigation", { name: "Resume sections" }).getByRole("link", { name: /^Education/ }).click();
      await expect(field(page, "College / institution")).toHaveValue("VIT Vellore");
      await expect(field(page, "CGPA")).toHaveValue("8.6");
      await page.getByRole("navigation", { name: "Resume sections" }).getByRole("link", { name: /^Projects/ }).click();
      await expect(field(page, "Project name")).toHaveValue("PlacementTracker");
      await expect(field(page, "Technology 2")).toHaveValue("Supabase");
      await expect(page.getByRole("radio", { name: "Modern", exact: true }).locator("visible=true")).toBeChecked();
      await expect(previewPage(page)).toHaveAttribute("data-template", "modern");
    });

    await test.step("download the PDF from the editor: real, ATS-readable text", async () => {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Download PDF" }).click(),
      ]);
      expect(download.suggestedFilename()).toBe("Priya_Sharma_Resume.pdf");
      const { text, totalPages } = await downloadedPdfText(download, test.info().outputPath("editor.pdf"));
      expect(totalPages).toBe(1);
      expect(text).toContain("Priya Sharma");
      expect(text).toContain(credentials.email);
      for (const heading of ["EDUCATION", "PROJECTS"]) expect(text).toContain(heading);
      expect(text).toContain("VIT Vellore");
      expect(text).toContain("PlacementTracker");
    });

    await test.step("live preview shows the data", async () => {
      const preview = page.getByRole("region", { name: "Resume preview" });
      await expect(preview).toBeVisible();
      await expect(preview).toContainText("Priya Sharma");
      await expect(preview).toContainText("VIT Vellore");
      await expect(preview).toContainText("CGPA 8.6/10");
      await expect(preview).toContainText("PlacementTracker");
      await expect(preview).toContainText("Tech: Next.js, Supabase");
      await expect(preview.getByText("Fits on one page")).toBeVisible();
    });

    await test.step("mobile: Preview tab, no horizontal scroll", async () => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.getByRole("tab", { name: "Preview" }).click();
      await expect(page.getByRole("region", { name: "Resume preview" })).toContainText("Priya Sharma");
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth).toBeLessThanOrEqual(375);
      await page.getByRole("tab", { name: "Edit" }).click();
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await test.step("rename on the dashboard", async () => {
      await page.goto("/dashboard");
      await page.getByRole("button", { name: "Actions for Untitled resume" }).first().click();
      await page.getByRole("menuitem", { name: "Rename" }).click();
      const dialog = page.getByRole("dialog", { name: "Rename resume" });
      await dialog.getByLabel("Title").fill(title);
      await dialog.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Resume renamed")).toBeVisible();
      await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    });

    await test.step("download the PDF from the dashboard menu", async () => {
      await page.getByRole("button", { name: `Actions for ${title}` }).click();
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("menuitem", { name: "Download PDF" }).click(),
      ]);
      expect(download.suggestedFilename()).toBe("Priya_Sharma_Resume.pdf");
      const { text } = await downloadedPdfText(download, test.info().outputPath("dashboard.pdf"));
      expect(text).toContain("Priya Sharma");
    });

    await test.step("duplicate", async () => {
      await page.getByRole("button", { name: `Actions for ${title}` }).click();
      await page.getByRole("menuitem", { name: "Duplicate" }).click();
      await expect(page.getByRole("link", { name: `Copy of ${title}`, exact: true })).toBeVisible();
    });

    await test.step("delete both", async () => {
      for (const name of [`Copy of ${title}`, title]) {
        await page.getByRole("button", { name: `Actions for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
        await expect(page.getByRole("link", { name, exact: true })).toBeHidden();
      }
    });
  });
});
