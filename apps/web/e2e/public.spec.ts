import { expect, expectUrl, hasCredentials, login, test } from "./fixtures";

test("landing page presents matching, tailoring and PDF as available", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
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
    await link.scrollIntoViewIfNeeded();
    await expect.poll(async () => (await link.boundingBox())?.width).toBeGreaterThanOrEqual(44);
    await expect.poll(async () => (await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const popup = page.waitForEvent("popup");
    await link.click();
    await (await popup).close();
    await expect(consent).not.toBeChecked();
  }
});

for (const [intent, label] of [["optimize", "Optimize for a job"], ["edit", "Edit my resume"], ["build", "Build my first resume"]]) {
  test(`preserves ${intent} through signup and returning login without collecting content`, async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
    await expect(page.locator('input[type=file], textarea')).toHaveCount(0);
    await page.getByText(label, { exact: true }).first().click();
    const next = `/dashboard?intent=${intent}`;
    await expect(page.getByRole("link", { name: /Already have an account/ })).toHaveAttribute("href", `/login?intent=${intent}&next=${encodeURIComponent(next)}`);
    await page.getByRole("link", { name: "Sign up to continue" }).click();
    await expectUrl(page, "/signup", { intent });
    // Next keeps previous routes mounted. Check the active form's submitted field.
    const main = page.getByRole("main");
    await expect(main.locator('form input[type=hidden][name=intent]')).toHaveValue(intent);
    const loginLink = main.getByRole("link", { name: "Log in", exact: true });
    await expect(loginLink).toHaveAttribute("href", `/login?next=${encodeURIComponent(next)}`);
    await loginLink.click();
    await expectUrl(page, "/login", { next });
    await expect(main.locator('form input[type=hidden][name=next]')).toHaveValue(next);
  });
}

test("signed-in signup link preserves the selected dashboard intent", async ({ page }) => {
  test.skip(!hasCredentials);
  await login(page);
  await page.goto("/signup?intent=optimize");
  await expectUrl(page, "/dashboard", { intent: "optimize" });
  await expect(page.getByText("Let's optimize your resume for a job")).toBeVisible();
});

for (const width of [375, 390, 768, 1024, 1440]) {
  test(`landing layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width < 400) await expect(page.getByRole("link", { name: "Sign up to continue" })).toBeInViewport({ ratio: 1 });
    await page.getByRole("radio").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Edit my resume" })).toBeChecked();
  });
}
