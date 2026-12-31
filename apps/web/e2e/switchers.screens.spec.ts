import { test, expect, type Locator, type Page } from "@playwright/test";
import { layoutPdf, sixPagePdf } from "../test/fixtures/import/fixtures";
import { seedLongResume } from "./bullet-pages";
import {
  credentials, deleteAllResumes, field, hasCredentials, login, openMode, openSection, openTemplates,
  runAnalysis, seedTailorResume, skipTourIfShown, TAILOR_JD,
} from "./fixtures";

/**
 * Job switchers P1 review screenshots (docs/job-switchers.md), at 1280 and 375:
 * every screen whose copy or defaults P1 changes. CI runs this spec twice on the
 * switchers-p1 branch: on the branch ("after"), and on a worktree of main with
 * SCREENS_PHASE=before ("before"), so the files pair up by name:
 * switchers-<before|after>-<state>-<width>.png. Only helpers that exist on main
 * are used, and controls are found by text that works before and after.
 */
const dir = process.env.SCREENSHOTS_DIR;
const phase = process.env.SCREENS_PHASE === "before" ? "before" : "after";
const stack = process.env.E2E_LOCAL_URL;
test.skip(!dir || !credentials.email.endsWith("@example.test") || !hasCredentials || !stack || !["localhost", "127.0.0.1"].includes(new URL(stack).hostname),
  "Disposable local screenshot stack only");

async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

async function shot(page: Page, state: string, target?: Locator, full = false) {
  for (const width of [1280, 375]) {
    await resize(page, width);
    if (target) {
      await expect(target.first()).toBeVisible();
      await target.first().evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    }
    await page.screenshot({ path: `${dir}/switchers-${phase}-${state}-${width}.png`, fullPage: full, animations: "disabled" });
  }
  await resize(page, 1280);
}

/** A new empty resume, before (Create blank / Create your first resume) or after (the two starts). */
async function startResume(page: Page, start: "first" | "experienced" = "first") {
  const choices = page.getByRole("group", { name: "Start a resume" });
  const trigger = page.locator('[data-tour="new-resume"]').first();
  await expect(trigger).toBeVisible();
  if (await choices.isVisible()) {
    await choices.getByRole("button", { name: start === "first" ? "First resume" : "I have work experience", exact: true }).click();
  } else if ((await trigger.getAttribute("aria-haspopup")) === "menu") {
    await trigger.click();
    const item = start === "experienced" ? /^I have work experience$|^Create blank$/ : /^First resume|^Create blank$/;
    await page.getByRole("menuitem", { name: item }).first().click();
  } else {
    await trigger.click();
  }
  await page.waitForURL(/\/resume\/[0-9a-f-]{36}/, { timeout: 45_000 });
}

test.beforeEach(async ({ page, baseURL }) => {
  expect(baseURL).toBe("http://localhost:3100");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await resize(page, 1280);
});
test.afterAll(async ({ browser }) => deleteAllResumes(browser));

test("public: landing goal hint, sign-up and the social image", async ({ page }) => {
  await page.goto("/");
  await shot(page, "landing", page.getByText(/^After sign-up/));
  await page.goto("/signup?intent=build");
  await shot(page, "signup-build", page.getByText(/Create a free account/));
  await page.goto("/opengraph-image");
  await shot(page, "og-image");
});

test("dashboard: empty state, tour, intent banner, getting started and the New resume menu", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await deleteAllResumes(browser);
  await login(page);
  const tour = page.locator("[data-onboarding]");
  await tour.waitFor({ state: "attached", timeout: 30_000 });
  if ((await tour.getAttribute("data-onboarding")) === "open") {
    await page.getByRole("button", { name: "Start tour" }).click();
    await shot(page, "tour-first-step", page.getByText(/^Step 1 of \d+$/));
  }
  await page.goto("/dashboard");
  await skipTourIfShown(page);
  await shot(page, "dashboard-empty", undefined, true);
  await page.goto("/dashboard?intent=build");
  await shot(page, "intent-build", page.getByRole("heading", { name: /^Let's build your/ }));
  await page.goto("/dashboard");
  await startResume(page, "experienced");
  await page.goto("/dashboard");
  await shot(page, "dashboard-getting-started", page.getByText("Build your resume"));
  await page.locator('[data-tour="new-resume"]').first().click();
  await shot(page, "new-menu", page.getByRole("menu"));
  await page.keyboard.press("Escape");
});

test("editor: empty sections, a new role, summary placeholder and the template picker", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  await skipTourIfShown(page);
  await startResume(page);
  await field(page, "Full name").fill("Rohan Mehta");
  await openSection(page, "Education");
  await shot(page, "education-empty", page.locator("#editor-section-heading"));
  await openSection(page, "Experience");
  await page.getByRole("button", { name: "Add experience" }).click();
  await field(page, "Role").last().fill("Software Engineer");
  await field(page, "Organization").last().fill("Example Payments Pvt. Ltd.");
  await field(page, "Organization").last().press("Tab");
  await shot(page, "experience-new-role", page.locator("#editor-section-heading"));
  await openSection(page, "Projects");
  await shot(page, "projects-empty", page.locator("#editor-section-heading"));
  await openSection(page, "Summary");
  await shot(page, "summary-empty", page.locator("#editor-section-heading"));
  await openTemplates(page);
  await shot(page, "templates-experienced", page.getByRole("group", { name: "Experienced" }));
});

test("a two-page resume: page count and the Style tab's Fit to one page", async ({ page }) => {
  test.setTimeout(240_000);
  await seedLongResume(page);
  await shot(page, "page-count", page.getByText(/^2 pages$/));
  await openTemplates(page);
  await page.getByRole("tab", { name: "Style" }).click();
  await shot(page, "style-two-pages", page.getByText(/^Your resume is 2 pages/));
});

test("analysis: the workspace tour's score step", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  await skipTourIfShown(page);
  await startResume(page);
  await field(page, "Full name").fill("Rohan Mehta");
  await field(page, "Headline").fill("Backend Engineer");
  await openMode(page, "Edit");
  await runAnalysis(page, { tour: "keep" });
  await shot(page, "workspace-tour-score", page.getByText(/^Step 1 of \d+$/));
});

test("tailoring: the years-of-experience note", async ({ page }) => {
  test.setTimeout(240_000);
  await login(page);
  await skipTourIfShown(page);
  const id = await seedTailorResume(page);
  await page.goto(`/resume/${id}?view=tailoring`);
  await field(page, "Job description").fill(`${TAILOR_JD}\n- 2+ years of frontend development experience`);
  await page.getByRole("button", { name: "Check my match", exact: true }).click();
  await shot(page, "match-experience", page.getByText(/^From the dates of your work entries/));
});

test("import: a PDF over the page limit", async ({ page }) => {
  await login(page);
  await skipTourIfShown(page);
  await page.goto("/resume/import");
  await page.locator('input[type="file"]').setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(sixPagePdf()) });
  await page.getByRole("button", { name: "Read my resume" }).click();
  await shot(page, "import-too-many-pages", page.getByText(/^That PDF has more than/));
});

test("import: a job the file gives no type for", async ({ page }) => {
  test.setTimeout(120_000);
  await login(page);
  await skipTourIfShown(page);
  await page.goto("/resume/import");
  // A fictional resume whose job line names no type (no "Intern"): before, it was saved as an
  // internship; after, review asks for "Type of work".
  await page.locator('input[type="file"]').setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(layoutPdf("experienced")) });
  await page.getByRole("button", { name: "Read my resume" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check your imported resume" })).toBeVisible({ timeout: 60_000 });
  await shot(page, "import-untyped-warning", page.getByRole("heading", { name: "Please check" }));
  await shot(page, "import-untyped-entry", page.getByRole("region", { name: "Experience" }));
});
