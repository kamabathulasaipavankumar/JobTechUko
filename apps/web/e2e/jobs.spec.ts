import { spawn } from "node:child_process";
import { expect, test } from "./fixtures";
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

  test("disabled tracker returns HTTP 404", async ({ request }) => {
    const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3102"], {
      env: { ...process.env, JOBS_ENABLED: "false", AI_PROVIDER: "fake", GROQ_API_KEY: "", GEMINI_API_KEY: "" },
      stdio: "ignore",
    });
    try {
      await expect.poll(async () => {
        if (server.exitCode !== null) throw new Error("Disabled server exited");
        return request.get("http://127.0.0.1:3102/jobs", { maxRedirects: 0 }).then(r => r.status(), () => 0);
      }).toBe(404);
    } finally {
      server.kill();
    }
  });
});
