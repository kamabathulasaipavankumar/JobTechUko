import { expect, test } from "./fixtures";

test("landing page presents matching, tailoring and PDF as available", async ({ page }) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "PDF download" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Job-description matching" })).toBeVisible();
  await expect(main.getByText(/monthly allowance/)).toBeVisible();
  await expect(main.getByText(/coming soon/i)).toHaveCount(0);
});

test("mobile policy links are separate from signup consent", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 850 });
  await page.goto("/signup");
  const consent = page.getByRole("checkbox", { name: /I agree/ });
  for (const name of ["Privacy Policy", "Terms"]) {
    const link = page.getByRole("main").getByRole("link", { name, exact: true });
    await expect(link).toBeVisible();
    const box = await link.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
    const popup = page.waitForEvent("popup");
    await link.click();
    await (await popup).close();
    await expect(consent).not.toBeChecked();
  }
});
