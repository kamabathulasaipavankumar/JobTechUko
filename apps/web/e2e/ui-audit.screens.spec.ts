import { createClient } from "@supabase/supabase-js";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { layoutPdf, twoColumnPdf } from "../test/fixtures/import/fixtures";
import {
  credentials, cardMenu, deleteAllResumes, designPanel, field, hasCredentials, importPdfToReview,
  login, newResume, openMode, openSection, openTemplates, runAnalysis, seedTailorResume,
  skipTourIfShown, TAILOR_JD, TAILOR_RESUME, waitForSaved,
} from "./fixtures";
import { addJob, openJobs } from "./jobs-flow";

const dir = process.env.SCREENSHOTS_DIR;
const stack = process.env.E2E_LOCAL_URL;
test.skip(!dir || !credentials.email.endsWith("@example.test") || !hasCredentials || !stack || !["localhost", "127.0.0.1"].includes(new URL(stack).hostname),
  "Disposable local screenshot stack only");

const sizes = [1280, 375];
async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 375 ? 812 : width === 768 ? 1024 : 800 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done())));
  });
}

async function shot(page: Page, state: string, target?: Locator, tablet = false, full = false) {
  for (const width of tablet ? [1280, 768, 375] : sizes) {
    await resize(page, width);
    if (target) {
      await expect(target).toBeVisible();
      await target.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    }
    const path = dir + "/audit-" + state + "-" + width;
    await page.screenshot({ path: path + ".png", animations: "disabled" });
    if (full) await page.screenshot({ path: path + "-full.png", fullPage: true, animations: "disabled" });
  }
  await resize(page, 1280);
}

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const modal = (page: Page) => page.getByRole("dialog").or(page.getByRole("alertdialog")).last();
async function dismiss(page: Page) {
  await page.keyboard.press("Escape");
  await expect(modal(page)).toBeHidden();
}
async function dashboard(page: Page) {
  await login(page);
  await skipTourIfShown(page);
}

test.beforeEach(async ({ page, baseURL }) => {
  expect(baseURL).toBe("http://localhost:3100");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await resize(page, 1280);
});

test("public pages, policies and unavailable destinations", async ({ page }) => {
  for (const path of ["", "contact", "privacy", "terms", "refund-policy", "profile-unavailable", "audit-not-found"]) {
    await page.goto("/" + path);
    await shot(page, path || "home", undefined, false, true);
  }
});

test("authentication, callback errors and recovery", async ({ page }) => {
  for (const path of ["signup", "login", "forgot-password"]) {
    await page.goto("/" + path);
    await expect(page.getByRole("textbox", { name: "Email", exact: true })).toBeEnabled();
    await shot(page, path, undefined, false, true);
  }
  await page.getByLabel("Email").fill("invalid");
  await button(page, "Send reset link").click();
  await shot(page, "invalid-email", page.getByText("Enter a valid email address"));
  await page.getByLabel("Email").fill("audit@example.test");
  await button(page, "Send reset link").click();
  await shot(page, "cooldown", page.getByText(/If an account uses this email/));
  await page.goto("/reset-password");
  await shot(page, "expired", page.getByRole("main").getByRole("alert"));
  await page.goto("/reset-password#token_hash=synthetic");
  await shot(page, "reset", page.getByLabel("New password", { exact: true }));
  await page.getByLabel("New password", { exact: true }).fill("synthetic-password");
  await page.getByLabel("Confirm password").fill("different");
  await button(page, "Update password").click();
  await shot(page, "mismatch", page.getByText("Passwords do not match"));
  for (const category of ["cancelled", "unavailable", "callback", "network"]) {
    await page.goto("/login?auth_error=" + category);
    await expect(page.getByLabel("Email", { exact: true })).toBeEnabled();
    await shot(page, "google-" + category, page.getByRole("main").getByRole("alert"));
  }
});

test("consent for a fresh, disposable local student", async ({ page }) => {
  // The usual NULL and OLD accounts have already accepted in the main E2E run.
  const db = createClient(stack!, process.env.E2E_LOCAL_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const account = { email: "audit-" + crypto.randomUUID() + "@example.test", password: crypto.randomUUID() };
  const signup = await db.auth.signUp(account);
  expect(Boolean(signup.data.session), "Local auto-confirmed synthetic signup").toBe(true);
  await login(page, account);
  await shot(page, "consent", page.getByRole("alertdialog", { name: "Your privacy, in short" }));
});

test("account deletion notice without deleting an account", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "account-deleted", value: "1", url: baseURL! }]);
  await page.goto("/");
  await shot(page, "deleted", page.getByText("Your account has been deleted."));
});

test("tracker and shared posting", async ({ page }) => {
  await openJobs(page);
  await shot(page, "jobs-empty", undefined, true);
  expect((await page.request.post("/jobs/share", { form: {
    title: "Graduate Engineer", url: "https://example.org/careers",
  }, maxRedirects: 0 })).status()).toBe(303);
  await page.reload();
  await shot(page, "jobs-share", page.getByText("Shared from example.org"), true);
  await dismiss(page);
  await button(page, "Add job").click();
  await shot(page, "jobs-add", modal(page), true);
  await modal(page).getByLabel("Posting link").fill("http://example.org/opening");
  await shot(page, "jobs-http", modal(page).getByLabel("Posting link"), true);
  await dismiss(page);
  await addJob(page, "Developer", "Example Systems", "Pune");
  const status = page.getByRole("combobox", { name: /Status for Developer/ });
  await status.selectOption("applied");
  await expect(status).toHaveValue("applied");
  await shot(page, "jobs", undefined, true);
  await button(page, "Status history").click();
  await shot(page, "jobs-history", modal(page), true);
  await dismiss(page);
  const search = page.getByRole("searchbox", { name: "Search jobs" });
  await search.fill("unmatched");
  await shot(page, "jobs-no-results", button(page, "Clear filters"), true);
  await search.clear();
  await button(page, "Tailor to this job").click();
  await shot(page, "jobs-tailor", modal(page), true);
  await dismiss(page);
  for (const name of ["Edit", "Delete"]) {
    await button(page, "More for Developer").click();
    const item = page.getByRole("menuitem", { name });
    if (name === "Edit") await shot(page, "jobs-menu", item, true);
    await item.click();
    await shot(page, "jobs-" + name.toLowerCase(), modal(page), true);
    await dismiss(page);
  }
});

test.describe("synthetic resume workspace", () => {
  test.beforeEach(async ({ browser }) => deleteAllResumes(browser));
  test.afterEach(async ({ browser }) => deleteAllResumes(browser));

  test("welcome, dashboard, account and allowance", async ({ page }) => {
    await login(page);
    await page.locator("[data-onboarding]").waitFor({ state: "attached" });
    if (await page.locator('[data-onboarding="open"]').count()) {
      await shot(page, "tour", button(page, "Start tour"), true);
    }
    await skipTourIfShown(page);
    await shot(page, "dashboard", undefined, true);
    for (const intent of ["build", "edit", "optimize"]) {
      await page.goto("/dashboard?intent=" + intent);
      await skipTourIfShown(page);
      await shot(page, "dashboard-" + intent, undefined, true);
    }
    await button(page, /^AI · \d+ left$/).click();
    await expect(button(page, /^AI · \d+ left$/)).toHaveAttribute("aria-expanded", "true");
    await shot(page, "usage", undefined, true);
    await page.keyboard.press("Escape");
    await button(page, /Account menu for/).click();
    const remove = page.getByRole("menuitem", { name: /Delete account/ });
    await shot(page, "account", remove, true);
    await remove.click();
    await shot(page, "delete-account", modal(page), true);
  });

  test("dashboard menus and safety prompts", async ({ page }) => {
    await dashboard(page);
    await newResume(page);
    await field(page, "Full name").fill("Priya Sharma");
    await openSection(page, "Summary");
    await field(page, "Professional summary").fill("Built a tracker for [N] students.");
    await field(page, "Professional summary").blur();
    await waitForSaved(page);
    await page.goto("/dashboard");
    await skipTourIfShown(page);
    const trigger = cardMenu(page, "Untitled resume");
    await shot(page, "resumes", trigger, true);
    await button(page, "List view").click();
    await shot(page, "resume-list", trigger, true);
    await page.goto("/dashboard?q=unmatched");
    await shot(page, "resume-search", page.getByText(/No resumes match/).first(), true);
    await page.goto("/dashboard");
    await skipTourIfShown(page);
    await button(page, /New resume/).click();
    await shot(page, "new-menu", page.getByRole("menuitem", { name: "First resume (student or fresher)" }), true);
    await page.keyboard.press("Escape");
    for (const [action, state] of [["Rename","rename"],["Download PDF","placeholder"],["Delete","delete"]] as const) {
      await trigger.click();
      const item = page.getByRole("menuitem", { name: action });
      if (state === "rename") await shot(page, "card-menu", item, true);
      await item.click();
      if (state === "rename") {
        const title = page.getByRole("textbox", { name: "Resume title" });
        await shot(page, state, title, true);
        await title.press("Escape");
        await expect(title).toBeHidden();
        continue;
      }
      await shot(page, state, modal(page), true);
      if (state === "delete") {
        await modal(page).getByRole("button", { name: "Delete", exact: true }).click();
        await shot(page, "undo", button(page, "Undo"), true);
      } else await dismiss(page);
    }
  });

  test("editor fields, navigation and panels", async ({ page }) => {
    await dashboard(page);
    await newResume(page);
    for (const section of ["Basics", "Summary", "Education", "Experience", "Projects", "Skills",
      "Achievements", "Certifications", "Positions of responsibility", "Extracurriculars", "Languages"]) {
      await openSection(page, section);
      await shot(page, section === "Basics" ? "editor" : "editor-" + section.split(" ")[0]!.toLowerCase(), undefined, true);
    }
    await resize(page, 375);
    await button(page, "Reorder sections").click();
    await expect(modal(page)).toBeVisible();
    await page.screenshot({ path: dir + "/audit-reorder-375.png", animations: "disabled" });
    await dismiss(page);
  });

  test("design and workspace modes", async ({ page }) => {
    await dashboard(page);
    await seedTailorResume(page);
    for (const mode of ["Analysis", "Tailoring", "Edit"] as const) {
      await openMode(page, mode);
      await shot(page, mode.toLowerCase(), undefined, true);
    }
    await openTemplates(page);
    const panel = designPanel(page);
    await shot(page, "templates", panel, true);
    await panel.getByRole("tab", { name: "Style" }).click();
    await shot(page, "style", panel, true);
    await panel.getByRole("button", { name: "Advanced layout" }).click();
    await shot(page, "advanced", panel.getByLabel("Title for Skills"), true);
  });

  for (const original of [true, false]) {
    test("import " + (original ? "original" : "fallback"), async ({ page }) => {
      await dashboard(page);
      if (original) {
        await page.goto("/resume/import");
        await shot(page, "import", button(page, "Read my resume"));
        await page.locator('input[type="file"]').setInputFiles({ name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("test") });
        await shot(page, "import-invalid", page.getByRole("main").getByRole("alert").first());
        await page.getByText("Paste text", { exact: true }).click();
        await shot(page, "import-paste", page.locator("textarea:visible").first());
        await page.goto("/dashboard");
        await skipTourIfShown(page);
      }
      await importPdfToReview(page, original ? layoutPdf("campus") : twoColumnPdf());
      await shot(page, original ? "review" : "review-fallback", undefined, false, true);
      await button(page, "Cancel").click();
      await shot(page, "discard", modal(page));
    });
  }

  test("feedback results", async ({ page }) => {
    await dashboard(page);
    await seedTailorResume(page);
    await runAnalysis(page);
    await shot(page, "feedback", undefined, true);
  });

  test("delayed and disconnected save with retry", async ({ page }) => {
    await dashboard(page);
    await newResume(page);
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/resume/**", async route => {
      if (!route.request().headers()["next-action"]) return route.continue();
      await waiting;
      await route.abort("internetdisconnected");
    });
    await field(page, "Full name").fill("Ananya Iyer");
    try {
      await shot(page, "saving", page.getByRole("status").getByText("Saving…"), true);
    } finally { release(); }
    // U01: "Not saved", the reason and Retry, in sight at every width.
    const failed = page.getByRole("status").filter({ hasText: "Not saved" }).locator("visible=true");
    await expect(failed).toContainText("Check your connection");
    const retry = failed.getByRole("button", { name: "Retry" });
    await shot(page, "save-error", retry, true);
    await page.unroute("**/resume/**");
    await retry.click();
    await waitForSaved(page);
    await shot(page, "saved", undefined, true);
  });

  test("inline edit, validation and phone preview", async ({ page }) => {
    await dashboard(page);
    await seedTailorResume(page);
    await resize(page, 375);
    await openMode(page, "Preview");
    const name = page.locator('[data-preview-page] [data-find="personal::fullName"]').first();
    await expect(name).toBeVisible();
    await page.screenshot({ path: dir + "/audit-preview-375.png" });
    await name.click();
    await expect(field(page, "Full name")).toBeFocused();
    await resize(page, 1280);
    await page.getByRole("switch", { name: "Edit on the page" }).click();
    await name.click();
    const editor = page.locator("[data-inline-input]");
    await editor.fill("Ananya Iyer");
    await page.screenshot({ path: dir + "/audit-inline-1280.png" });
    await editor.fill("");
    await expect(editor).toHaveAttribute("aria-invalid","true");
    await page.screenshot({ path: dir + "/audit-inline-invalid-1280.png" });
  });

  test("export, feedback and mobile overflow", async ({ page }) => {
    await dashboard(page);
    await seedTailorResume(page);
    await button(page, "Download").filter({ visible: true }).click();
    await shot(page, "download", page.getByRole("menuitem", { name: /PDF/ }), true);
    await page.keyboard.press("Escape");
    await resize(page, 375);
    await button(page, "More actions").click();
    await expect(page.getByRole("menuitem", { name: "Report a bug" })).toBeVisible();
    await page.screenshot({ path: dir + "/audit-overflow-375.png", animations: "disabled" });
    await page.getByRole("menuitem", { name: "Report a bug" }).click();
    await shot(page, "bug", modal(page), true);
    await button(page, "Send report").click();
    await shot(page, "bug-required", modal(page), true);
  });

  test("held feedback request and connection failure", async ({ page }) => {
    await dashboard(page);
    await seedTailorResume(page);
    await openMode(page, "Analysis");
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/analysis", async route => {
      await waiting;
      await route.abort("internetdisconnected");
    });
    await button(page, "Get AI feedback").click();
    try {
      await shot(page, "analyzing", page.getByRole("dialog", { name: "Getting AI feedback" }), true);
    } finally { release(); }
    await shot(page, "analysis-error", button(page, /Try again/).first(), true);
  });

  test("match, proposals, handoff and application documents", async ({ page }) => {
    test.setTimeout(240_000);
    await dashboard(page);
    const id = await seedTailorResume(page);
    await page.goto("/resume/" + id + "?view=tailoring");
    await field(page, "Job description").fill(TAILOR_JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    for (const [endpoint, start] of [["match", "Check my match"], ["proposals", "Tailor my resume"]] as const) {
      let release!: () => void;
      const waiting = new Promise<void>(resolve => { release = resolve; });
      await page.route("**/api/tailor/" + endpoint, async route => {
        await waiting;
        await route.continue();
      });
      await button(page, start).click();
      try {
        await shot(page, endpoint + "-progress", modal(page));
      } finally { release(); }
      if (endpoint === "match") {
        await expect(button(page, "Tailor my resume")).toBeVisible({ timeout: 30_000 });
        await shot(page, "match", page.getByRole("heading", { name: "Job match" }));
        await button(page, "I know this: Jest").click();
        await shot(page, "skill", modal(page));
        await modal(page).getByLabel("Where did you use it?").selectOption({ label: "Project: " + TAILOR_RESUME.project });
        const chips = modal(page).getByRole("group", { name: /Start from a draft/ });
        await shot(page, "skill-drafts", chips);
        await modal(page).getByLabel("What did you do with it?").fill("Wrote tests for a student project.");
        await chips.getByRole("button").first().click();
        await shot(page, "skill-replace", page.getByRole("alertdialog"));
        await page.keyboard.press("Escape");
        await expect(page.getByRole("alertdialog")).toBeHidden();
        await dismiss(page);
      }
    }
    const summary = page.getByRole("group", { name: "Suggested change: Summary" });
    await shot(page, "proposals", summary);
    await summary.getByRole("button", { name: /^Accept: / }).click();
    await button(page, "Save as new resume").click();
    await shot(page, "save-copy", modal(page));
    await button(page, "Save tailored resume").click();
    await page.waitForURL(url => /^\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(id));
    const next = button(page, "Next: draft an application email");
    await shot(page, "copy-toast", next);
    await next.click();
    await button(page, "Mark as applied").click();
    await shot(page, "record-application", modal(page));
    await dismiss(page);
    for (const [name, card] of [
      ["email", page.locator("#application-drafts")],
      ["cover letter", page.getByRole("region", { name: "Cover letter", exact: true })],
    ] as const) {
      const prefix = name.replace(" ", "-");
      const create = card.getByRole("button", { name: "Use free template" });
      await shot(page, prefix + "-empty", create);
      await create.click();
      const more = button(page, "More " + name + " actions");
      await shot(page, prefix + "-draft", more);
      await shot(page, prefix + "-export", card.getByRole("button", { name: name === "email" ? "Copy all" : "Copy text" }));
      for (const action of ["replace", "delete"]) {
        await more.click();
        const item = page.getByRole("menuitem", { name: action === "replace" ? /Regenerate with AI/ : /Delete/ });
        if (action === "replace") await shot(page, prefix + "-menu", item);
        await item.click();
        await shot(page, prefix + "-" + action, modal(page));
        await dismiss(page);
      }
    }
  });
});

test("landing product preview and scroll reveals", async ({ page }) => {
  for (const [width, reduce] of [[375, false], [768, false], [1280, false], [375, true]] as const) {
    await resize(page, width);
    await page.emulateMedia({ reducedMotion: reduce ? "reduce" : "no-preference" });
    await page.goto("/");
    await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
    if (reduce) {
      await expect(page.locator(".landing-pending")).toHaveCount(0);
      for (const item of await page.locator("[data-reveal]").all()) {
        await expect(item).toHaveCSS("transform", "none");
        await expect(item).toHaveCSS("opacity", "1");
      }
    }
    for (const item of await page.locator("[data-reveal]").all()) {
      await item.scrollIntoViewIfNeeded();
      await expect(item).toHaveCSS("opacity", "1");
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    const suffix = width + (reduce ? "-reduced" : "") + ".png";
    await page.screenshot({ path: dir + "/landing-" + suffix, fullPage: true, animations: "disabled" });
    for (const [tab, name] of [["Fresher", "fresher"], ["Switching jobs", "switching"]] as const) {
      await page.getByRole("tab", { name: tab }).click();
      const panel = page.getByRole("tabpanel", { name: tab });
      await panel.scrollIntoViewIfNeeded();
      await page.screenshot({ path: dir + "/landing-" + name + "-" + suffix, animations: "disabled" });
      await panel.getByRole("slider", { name: /Compare before and after/ }).focus();
      await page.keyboard.press("End");
      await page.screenshot({ path: dir + "/landing-" + name + "-after-" + suffix, animations: "disabled" });
    }
  }
});
