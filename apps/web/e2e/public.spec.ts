import { expect, expectUrl, hasCredentials, login, test } from "./fixtures";

test("landing page presents matching, tailoring and PDF as available", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Job tracker" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "PDF download" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Job-description matching" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(main.getByRole("tab", { name: "Fresher" })).toHaveAttribute("aria-selected", "true");
  await expect(main.getByRole("tab", { name: "Switching jobs" })).toBeVisible();
  await expect(main.getByRole("img")).toHaveCount(0);
  const faq = main.getByText("Is it free?", { exact: true });
  await faq.focus();
  await page.keyboard.press("Enter");
  await expect(main.getByText(/monthly allowance/)).toBeVisible();
  await expect(main.getByText(/coming soon/i)).toHaveCount(0);
});

const EXAMPLE_FACTS = {
  Fresher: ["Ananya Iyer", "Backend Developer Intern", "Example Fintech Pvt. Ltd.", "6 REST endpoints", "4s", "300ms",
    "CampusConnect", "400+ students"],
  "Switching jobs": ["Arjun Rao", "arjun.rao@example.com", "Software Engineer (Frontend)", "SaaS company", "2+ years",
    "two products", "20+ pages", "Multi-Tenant Admin Platform"],
};

test("compare whole resumes for a fresher and a job switcher, by keyboard or pointer, in three templates", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
  const tabs = page.getByRole("tablist", { name: "Example resume" });
  await expect(page.getByRole("tabpanel")).toHaveCount(1);
  let panel = page.getByRole("tabpanel", { name: "Fresher" });
  const slider = panel.getByRole("slider", { name: /Compare before and after/ });
  const frame = panel.locator("[data-comparison]");
  await frame.scrollIntoViewIfNeeded();
  const height = await frame.evaluate(el => el.getBoundingClientRect().height);
  await expect(slider).toHaveValue("50");
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(slider).toHaveValue("0");
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveValue("1");
  await page.keyboard.press("End");
  await expect(slider).toHaveValue("100");
  expect(await frame.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  // Drag: the divider follows the pointer.
  const box = (await frame.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(60);
  await expect(frame).toHaveCSS("touch-action", "pan-y");
  for (const pill of ["Before", "After"]) await expect(frame.getByText(pill, { exact: true })).toBeVisible();

  for (const [label, facts] of Object.entries(EXAMPLE_FACTS)) {
    const tab = tabs.getByRole("tab", { name: label });
    if (label !== "Fresher") {
      await tabs.getByRole("tab", { name: "Fresher" }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(tab).toBeFocused();
    }
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toHaveCount(1);
    panel = page.getByRole("tabpanel", { name: label });
    // A fixed crop: switching examples never changes the frame's height.
    expect(await panel.locator("[data-comparison]").evaluate(el => el.getBoundingClientRect().height)).toBe(height);
    for (const side of ["before", "after"]) {
      const layer = panel.locator(`[data-side="${side}"]`);
      for (const fact of facts) await expect(layer).toContainText(fact);
    }
  }

  // The template switcher re-renders both examples' sides.
  for (const template of ["modern", "compact", "classic"]) {
    await page.locator("label").filter({ hasText: new RegExp(`^${template}$`, "i") }).click();
    await expect(panel.locator(`[data-side="after"] article[data-template="${template}"]`)).toHaveCount(1);
  }
  await tabs.getByRole("tab", { name: "Fresher" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Ananya Iyer");
});

test("landing hero opens signup and login", async ({ page }) => {
  for (const [name, path] of [["Create your free resume", "/signup"], ["Log in", "/login"]]) {
    await page.goto("/");
    await page.getByRole("region", { name: /Build a resume/ }).getByRole("link", { name }).click();
    await expectUrl(page, path);
  }
});

test("landing content and primary actions work without JavaScript", async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  try {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Job tracker" })).toBeVisible();
    await expect(page.getByRole("tablist")).toHaveCount(0);
    for (const name of ["Fresher", "Switching jobs"]) {
      await expect(page.getByRole("tabpanel", { name }).locator("[data-comparison]")).toBeVisible();
    }
    await expect(page.locator("[data-reveal]").first()).toHaveCSS("opacity", "1");
    await page.getByText("Is it free?", { exact: true }).click();
    await expect(page.getByText(/monthly allowance/)).toBeVisible();
    await page.getByRole("link", { name: "Create your free resume" }).first().click();
    await expectUrl(page, "/signup");
  } finally {
    await page.close();
  }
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

for (const width of [320, 375, 390, 768, 1024, 1440]) {
  test(`landing layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator('[data-hydrated="true"] input[name=intent]').first()).toBeAttached();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (width < 400) await expect(page.getByRole("link", { name: "Create your free resume" }).first()).toBeInViewport({ ratio: 1 });
    await page.getByRole("radio").first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("radio", { name: "Edit my resume" })).toBeChecked();
  });
}
