import { expect, test } from "./fixtures";
import { addJob, openJobs } from "./jobs-flow";

test("tracker empty state, list and form on desktop and phone", async ({ page }) => {
  const dir = process.env.SCREENSHOTS_DIR;
  test.skip(!dir || !process.env.E2E_LOCAL_URL, "Local CI screenshots only");
  await openJobs(page);
  const shoot = async (state: string) => {
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: width === 375 ? 667 : 850 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({ path: `${dir}/jobs-${state}-${width}.png`, animations: "disabled" });
    }
  };
  await shoot("empty");
  const shared = await page.request.post("/jobs/share", {
    form: { url: "https://www.naukri.com/job-listings-example", title: "Graduate Engineer" }, maxRedirects: 0,
  });
  expect(shared.status()).toBe(303);
  await page.reload();
  const dialog = page.getByRole("dialog", { name: "Add job" });
  await expect(dialog.getByText("Shared from www.naukri.com")).toBeVisible();
  await page.screenshot({ path: `${dir}/jobs-shared-375.png`, animations: "disabled" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await addJob(page, "Graduate Engineer", "Example Systems", "Pune");
  await addJob(page, "Design Intern", "Example Studio", "Mumbai");
  const status = page.getByRole("combobox", { name: /Status for Design Intern/ });
  await status.selectOption("applied");
  await expect(status).toHaveValue("applied");
  await shoot("list");
  await page.getByRole("button", { name: "Add job" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shoot("dialog");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Tailor to this job" }).first().click();
  await expect(page.getByRole("dialog", { name: "Tailor to this job" })).toBeVisible();
  await shoot("tailor");
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: /Job tracker/ })).toBeVisible();
  await shoot("tracker-counts");
  await page.getByRole("button", { name: /Account menu for/ }).click();
  await expect(page.getByRole("menuitem", { name: "Jobs" })).toBeVisible();
  await page.screenshot({ path: `${dir}/jobs-menu-375.png` });
});
