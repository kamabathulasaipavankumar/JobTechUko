import { spawn } from "node:child_process";
import { expect, test, credentials, login, skipTourIfShown, seedTailorResume, field, TAILOR_JD, TAILOR_RESUME } from "./fixtures";
import { addJob, openJobs } from "./jobs-flow";

test.describe("Jobs tracker", () => {
  test.skip(!process.env.CI && !process.env.E2E_LOCAL_URL, "Requires the disposable local stack");

  test("add, apply, review history, edit, reload and delete", async ({ page }) => {
    await openJobs(page);
    const dialog = page.getByRole("dialog");
    await page.getByRole("button", { name: "Add job" }).click();
    await dialog.getByLabel("Role", { exact: true }).fill("Developer");
    await dialog.getByLabel("Company", { exact: true }).fill("Example");
    await dialog.getByLabel("Posting link").fill("http://in.linkedin.com/jobs/example");
    await expect(dialog.getByText(/connection is not secure/)).toBeVisible();
    await expect(dialog.getByRole("combobox", { name: "Source" })).toHaveValue("linkedin");
    await dialog.getByLabel("Private notes").fill("HiddenSearchToken");
    await dialog.getByRole("button", { name: "Save job" }).click();
    await expect(dialog).toBeHidden();
    const posting = page.getByRole("link", { name: /Open posting.*in.linkedin.com/ });
    await expect(posting).toHaveAttribute("target", "_blank");
    await expect(posting).toHaveAttribute("rel", "noopener noreferrer");
    const status = page.getByRole("combobox", { name: /Status for Developer/ });
    await status.selectOption("applied");
    await expect(status).toHaveValue("applied");
    await page.getByRole("button", { name: "Status history" }).click();
    await expect(dialog.getByRole("listitem")).toHaveCount(2);
    await expect(dialog.getByRole("listitem").first()).toContainText("Applied");
    await expect(dialog.getByRole("listitem").last()).toContainText("Saved");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "More for Developer" }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(dialog.getByLabel("Applied date")).toHaveValue(/^\d{4}-\d\d-\d\d$/);
    await dialog.getByLabel("Role", { exact: true }).fill("UI Engineer");
    await dialog.getByLabel("Applied date").fill("2025-05-10");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();
    await page.reload();
    await expect(page.getByRole("heading", { name: "UI Engineer" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Search jobs" }).fill("HiddenSearchToken");
    await expect(page.getByText("No results")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await page.getByRole("button", { name: "More for UI Engineer" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("Resumes are never deleted");
    await confirm.getByRole("button", { name: "Delete job" }).click();
    await expect(page.getByText("No saved jobs yet")).toBeVisible();
  });

  test("search counts precede status filtering and phone rows wrap", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await openJobs(page);
    await addJob(page, "Engineer", "Example", "Pune");
    await addJob(page, "Analyst", "Example", "Chennai");
    await addJob(page, "Intern", "Campus".repeat(20), "Pune");
    const status = page.getByRole("combobox", { name: /Status for Analyst/ });
    await status.selectOption("interview");
    await expect(status).toHaveValue("interview");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const targets = page.getByRole("main").locator("button:visible, select:visible, input:visible, a:visible");
    await expect.poll(() => targets.evaluateAll(els => els.every(el => {
      const box = el.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44;
    }))).toBe(true);
    const search = page.getByRole("searchbox", { name: "Search jobs" });
    await search.fill("example");
    await page.getByRole("button", { name: "Saved 1" }).click();
    await expect(page.getByRole("button", { name: "Interview 1" })).toBeVisible();
    await expect(page.getByRole("button", { name: "All 2" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Analyst" })).toBeHidden();
    await search.fill("Pune");
    await expect(page.getByRole("button", { name: "Saved 2" })).toBeVisible();
    await search.fill("Engineer");
    await expect(page.getByRole("button", { name: "All 1" })).toBeVisible();
  });

  test("keyboard-only add and status change", async ({ page }) => {
    await openJobs(page);
    const tabTo = async (target: ReturnType<typeof page.getByRole>) => {
      for (let i = 0; i < 32 && !await target.evaluate(el => el === document.activeElement); i++)
        await page.keyboard.press("Tab");
      await expect(target).toBeFocused();
    };
    await tabTo(page.getByRole("button", { name: "Add job" }));
    await page.keyboard.press("Enter");
    await tabTo(page.getByLabel("Role", { exact: true }));
    await page.keyboard.type("Designer");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Example");
    await page.keyboard.press("Enter");
    const status = page.getByRole("combobox", { name: /Status for Designer/ });
    await tabTo(status);
    await page.keyboard.press("ArrowDown");
    await expect(status).toHaveValue("applied");
  });

  test("share while signed out, review before save, cancel and ignore an expired share", async ({ page }) => {
    const db = await openJobs(page);
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    expect(manifest.share_target).toEqual({
      action: "/jobs/share", method: "POST", enctype: "application/x-www-form-urlencoded",
      params: { url: "url", text: "text", title: "title" },
    });
    for (const icon of manifest.icons) expect((await page.request.get(icon.src)).ok()).toBe(true);
    await page.context().clearCookies();
    const link = "https://www.naukri.com/job-listings-example";
    const share = () => page.request.post("/jobs/share", {
      form: { text: "Apply here: " + link, title: "Graduate Engineer" }, maxRedirects: 0,
    });
    const cookie = async () => (await page.context().cookies()).find(c => c.name === "job-share");
    const response = await share();
    expect(response.status()).toBe(303);
    const loginUrl = new URL(response.headers().location!, response.url());
    expect(loginUrl.pathname).toBe("/login");
    expect(loginUrl.searchParams.get("next")).toBe("/jobs");
    await page.goto(loginUrl.href);
    await expect(page.locator('form[data-hydrated="true"]')).toBeAttached();
    await page.getByLabel("Email").fill(credentials.email);
    await page.getByLabel("Password", { exact: true }).fill(credentials.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    const dialog = page.getByRole("dialog", { name: "Add job" });
    await expect(dialog.getByText("Shared from www.naukri.com")).toBeVisible();
    await expect(dialog.getByLabel("Posting link")).toHaveValue(link);
    await expect(dialog.getByLabel("Role", { exact: true })).toHaveValue("Graduate Engineer");
    await expect(dialog.getByLabel("Company", { exact: true })).toHaveValue("");
    expect((await db.from("tracked_jobs").select("id").throwOnError()).data).toEqual([]);
    await dialog.getByLabel("Company", { exact: true }).fill("Example Systems");
    await dialog.getByRole("button", { name: "Save job" }).click();
    await expect(page.getByRole("heading", { name: "Graduate Engineer" })).toBeVisible();
    expect(await cookie()).toBeUndefined();

    expect((await share()).status()).toBe(303);
    await page.reload();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    expect(await cookie()).toBeUndefined();
    await page.reload();
    await expect(page.getByRole("button", { name: "Add job" })).toBeEnabled();
    await expect(dialog).toBeHidden();

    await share();
    const active = (await cookie())!;
    const draft = JSON.parse(Buffer.from(active.value, "base64url").toString());
    const value = Buffer.from(JSON.stringify({ ...draft, expires: Date.now() - 60_000 })).toString("base64url");
    await page.context().addCookies([{ ...active, value }]);
    await page.reload();
    await expect(page.getByRole("button", { name: "Add job" })).toBeEnabled();
    await expect(dialog).toBeHidden();
    expect(await cookie()).toBeUndefined();
  });

  test("disabled tracker returns HTTP 404 and hides navigation and counts", async ({ request, page }) => {
    const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3102"], {
      env: { ...process.env, JOBS_ENABLED: "false", AI_PROVIDER: "fake", GROQ_API_KEY: "", GEMINI_API_KEY: "" },
      stdio: "ignore",
    });
    try {
      await expect.poll(async () => {
        if (server.exitCode !== null) throw new Error("Disabled server exited");
        return request.get("http://127.0.0.1:3102/jobs", { maxRedirects: 0 }).then(r => r.status(), () => 0);
      }).toBe(404);
      const origin = "http://127.0.0.1:3102";
      expect((await request.post(origin + "/jobs/share", { form: { url: "https://example.org" } })).status()).toBe(404);
      expect(await (await request.get(origin + "/manifest.webmanifest")).json()).not.toHaveProperty("share_target");
      await login(page);
      await page.goto("http://localhost:3102/dashboard");
      await expect(page).toHaveURL("http://localhost:3102/dashboard");
      // Cookies span localhost ports, but the onboarding dismissal is origin-specific.
      await skipTourIfShown(page);
      await expect(page.locator('[data-consent="given"]')).toBeAttached();
      await expect(page.getByRole("heading", { level: 1, name: /^Welcome\b/ })).toBeVisible();
      await expect(page.locator('a[href="/jobs"]')).toHaveCount(0);
      await expect(page.getByText("Job tracker")).toHaveCount(0);
      await page.setViewportSize({ width: 375, height: 667 });
      await page.getByRole("button", { name: /Account menu for/ }).click();
      await expect(page.getByRole("menuitem", { name: "Dashboard" })).toBeVisible();
      await expect(page.getByRole("menuitem", { name: "Jobs" })).toHaveCount(0);
      await page.goto("http://localhost:3102/privacy");
      await expect(page.getByRole("heading", { name: "Jobs you save." })).toBeVisible();
    } finally {
      server.kill();
    }
  });
});

test.describe("Tracker connections", () => {
  test.skip(!process.env.CI && !process.env.E2E_LOCAL_URL, "Disposable local stack only");

  test("dashboard counts and phone navigation", async ({ page }) => {
    await openJobs(page);
    await addJob(page, "Developer", "Example", "Pune");
    await page.goto("/dashboard");
    await expect(page.getByRole("link", { name: "Jobs", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Job tracker/ })).toContainText("1 total");
    await page.setViewportSize({ width: 375, height: 667 });
    await page.getByRole("button", { name: /Account menu for/ }).click();
    await page.getByRole("menuitem", { name: "Jobs" }).click();
    await expect(page).toHaveURL(/\/jobs$/);
    await expect(page.getByRole("heading", { name: "Developer" })).toBeVisible();
  });

  for (const stale of [false, true]) {
    test(stale ? "retry a stale link without AI usage, delete tracker and apply from unlinked copy"
      : "tailor, link, apply, interview and keep history after copy deletion", async ({ page }) => {
      const db = await openJobs(page);
      await page.goto("/dashboard");
      const base = await seedTailorResume(page);
      await page.goto("/jobs");
      await addJob(page, "Frontend Developer", "Example Tech", "Pune");
      await page.getByRole("button", { name: "Tailor to this job" }).click();
      const picker = page.getByRole("dialog", { name: "Tailor to this job" });
      const next = picker.getByRole("button", { name: "Continue to tailoring" });
      await expect(next).toBeDisabled();
      await picker.getByLabel("Full job description").fill(TAILOR_JD);
      await picker.getByLabel("Base resume").selectOption(base);
      await next.click();
      await expect(page).toHaveURL(/view=tailoring&tracked=/);
      const tracked = new URL(page.url()).searchParams.get("tracked")!;
      await expect(field(page, "Job description")).toHaveValue(TAILOR_JD);
      await expect(field(page, "Company (optional)")).toHaveValue("Example Tech");
      await expect(field(page, "Job title (optional)")).toHaveValue("Frontend Developer");
      await page.getByRole("button", { name: "Check my match" }).click();
      await page.getByRole("button", { name: "Tailor my resume" }).click({ timeout: 30_000 });
      await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
      const trackerKeys = () => page.evaluate(() => Object.keys(sessionStorage).filter(key => key.includes(":tracker:")));
      if (!stale) {
        page.on("dialog", dialog => void (dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss()));
        const bullet = page.getByRole("group", { name: `Suggested change: Projects · ${TAILOR_RESUME.project} · bullet 2` });
        await bullet.getByRole("button", { name: /^Decline suggestion:/ }).click();
        const usage = async () => (await db.from("ai_usage").select("id,status").order("id").throwOnError()).data;
        const charges = await usage();
        expect(charges.length).toBeGreaterThan(0);
        expect(await trackerKeys()).toEqual([expect.stringMatching(/:tracker:[a-f0-9]{64}$/)]);
        const restored = async () => {
          await page.reload();
          await expect(page.getByRole("heading", { level: 2, name: "Job match" })).toBeVisible();
          await expect(page.getByRole("group", { name: "Suggested change: Summary" }).getByText("Accepted")).toBeVisible();
          await expect(page.getByRole("button", { name: "Show declined (1)" })).toBeVisible();
          expect(await usage()).toEqual(charges);
        };
        await restored();
        const changed = TAILOR_JD + " Additional requirement.";
        const updateDescription = async (description: string) => {
          await db.from("tracked_jobs").update({ description }).eq("id", tracked).select("id").single().throwOnError();
        };
        await updateDescription(changed);
        await page.reload();
        await expect(field(page, "Job description")).toHaveValue(changed);
        await expect(page.getByRole("button", { name: "Check my match" })).toBeVisible();
        await expect(page.getByText("Accepted", { exact: true })).toHaveCount(0);
        await updateDescription(TAILOR_JD);
        await restored();
      }
      const stored = () => page.evaluate(id => [localStorage, sessionStorage].some(store =>
        Object.entries(store).some(([key, value]) => key.includes(id) || String(value).includes(id))), tracked);
      expect(await stored()).toBe(false);
      await page.getByRole("button", { name: "Save as new resume" }).click();
      if (stale) await db.from("tracked_jobs").update({ notes: "Another tab" }).eq("id", tracked).select("id").single().throwOnError();
      await page.getByRole("button", { name: "Save tailored resume" }).click();
      await page.waitForURL(url => url.pathname.startsWith("/resume/") && !url.pathname.includes(base));
      const copy = new URL(page.url()).pathname.split("/").at(-1)!;
      const panel = page.getByRole("region", { name: "Job tracker" });
      const link = async () => (await db.from("tracked_jobs").select("copy_id").eq("id", tracked).single().throwOnError()).data.copy_id;
      if (stale) {
        const retry = panel.getByRole("button", { name: "Retry link" });
        await expect(retry).toBeVisible();
        expect(await link()).toBeNull();
        const usage = async () => (await db.from("ai_usage").select("id,status").order("id").throwOnError()).data;
        const before = await usage();
        expect(before.length).toBeGreaterThan(0);
        await retry.click();
        await expect(panel.getByRole("button", { name: "Mark as applied" })).toBeVisible();
        expect(await usage()).toEqual(before);
      }
      await expect.poll(link).toBe(copy);
      expect(await trackerKeys()).toEqual([]);
      expect(await stored()).toBe(false);
      if (stale) {
        await page.goto("/jobs");
        await page.getByRole("button", { name: /More for Frontend/ }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("button", { name: "Delete job" }).click();
        await expect(page.getByText("No saved jobs yet")).toBeVisible();
        await page.goto(`/resume/${copy}?view=tailoring`);
        await expect(page.locator("#copy-match-heading")).toContainText("Tailored for");
      }
      await panel.getByRole("button", { name: "Mark as applied" }).click();
      const dialog = page.getByRole("dialog", { name: "Record application" });
      await dialog.getByLabel("Applied date").fill("2026-01-07");
      await dialog.getByRole("button", { name: "Save application" }).click();
      await expect(panel.getByRole("button", { name: "Edit applied date" })).toBeVisible();
      const applied = await db.from("tracked_jobs").select("id,status,applied_on").eq("copy_id", copy).single().throwOnError();
      expect(applied.data).toMatchObject({ status: "applied", applied_on: "2026-01-07" });
      expect(applied.data.id === tracked).toBe(!stale);
      await page.goto("/jobs");
      await expect(page.locator(`a[href="/resume/${copy}?view=tailoring"]`)).toBeVisible();
      const status = page.getByRole("combobox", { name: /Status for Frontend/ });
      await status.selectOption("interview");
      await expect(status).toHaveValue("interview");
      const jobState = async () => (await db.from("tracked_jobs").select("id,role,company,status,applied_on,notes,description,copy_id")
        .eq("id", applied.data.id).single().throwOnError()).data;
      const history = async () => (await db.from("tracked_job_events").select("*")
        .eq("tracked_id", applied.data.id).order("revision").throwOnError()).data;
      const before = await jobState();
      const events = await history();
      expect(before).toMatchObject({ copy_id: copy, status: "interview" });
      expect(events.map(event => event.status)).toEqual(stale ? ["applied", "interview"] : ["saved", "applied", "interview"]);
      await db.from("resumes").delete().eq("id", copy).select("id").single().throwOnError();
      await page.reload();
      await expect(page.getByText("No resume linked")).toBeVisible();
      await expect(page.getByRole("button", { name: "Tailor to this job" })).toBeEnabled();
      await expect(status).toHaveValue("interview");
      expect(await jobState()).toEqual({ ...before, copy_id: null });
      expect(await history()).toEqual(events);
      await db.from("resumes").delete().eq("id", base).throwOnError();
    });
  }
});
