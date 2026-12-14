import { expect, test } from "./fixtures";

test("landing page presents matching, tailoring and PDF as available", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "PDF download" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Job-description matching" })).toBeVisible();
  await expect(main.getByText(/monthly allowance/)).toBeVisible();
  await expect(main.getByText(/coming soon/i)).toHaveCount(0);
});
