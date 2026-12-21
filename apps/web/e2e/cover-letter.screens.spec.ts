import { expectClientError, TAILOR_JD, deleteAllResumes, expect, field, hasCredentials, login, seedTailorResume, skipTourIfShown, test } from "./fixtures";

const DIR = process.env.SCREENSHOTS_DIR;
const JD = TAILOR_JD;

test.describe("cover letter review screenshots", () => {
  test.skip(!hasCredentials || !DIR, "Needs the CI screenshot project and local test credentials.");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("empty, AI, partial fill, menu, replace confirmation and overflow", async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await login(page);
    await skipTourIfShown(page);
    const baseId = await seedTailorResume(page);

    // A tailored copy: match, tailor, accept one change, save.
    await page.goto(`/resume/${baseId}?view=tailoring`);
    await field(page, "Job description").fill(JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    await page.getByRole("button", { name: "Check my match" }).click();
    await page.getByRole("button", { name: "Tailor my resume" }).click({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 2, name: "Suggested changes" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("button", { name: "Save as new resume" }).click();
    await page.getByRole("button", { name: "Save tailored resume" }).click();
    await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
    await page.getByRole("button", { name: "Next: draft an application email" }).click();
    const card = page.getByRole("region", { name: "Cover letter" });
    const shoot = async (name: string) => {
      for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 2400 });
        await card.scrollIntoViewIfNeeded();
        await expect.poll(() => card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
        await expect.poll(() => card.locator("button:visible").evaluateAll(buttons =>
          buttons.every(b => b.getBoundingClientRect().height >= 44 && b.getBoundingClientRect().width >= 44)
        )).toBe(true);
        await card.screenshot({ path: `${DIR}/letter-${name}-${width}.png` });
      }
    };
    await shoot("empty");

    // Controlled response states for visual review only. Keep the real copy and editor.
    const api = "/api" + new URL(page.url()).pathname + "/cover-letter";
    let partial = false;
    await page.route("**" + api, route => route.fulfill({ json: { ok: true, draft: {
      v: 1, source: "ai", createdAt: new Date().toISOString(), editedAt: null,
      jobId: "0b9c6a1e-5d4f-4e3a-8b2c-1d0e9f8a7b6c", filled: partial ? ["fit"] : undefined,
      paragraphs: [
        "I am applying for the Frontend Developer position at Example Tech.",
        "I built the project dashboard with React and TypeScript. I tested the forms on small screens and improved keyboard navigation.",
        "I would like to bring this experience to your frontend team.",
        "Thank you for your time and consideration.",
      ],
    } } }));
    await card.getByRole("button", { name: "Draft with AI" }).click();
    await expect(card.getByText("Drafted with AI", { exact: true })).toBeVisible();
    await expect(card.getByText(/^Subject: Application for /)).toBeVisible();
    await expect(card.getByRole("button", { name: "Download Word (.docx)" })).toBeVisible();
    await shoot("ai");
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      await card.getByRole("button", { name: "More cover letter actions" }).click();
      const replace = page.getByRole("menuitem", { name: /Regenerate with AI/ });
      await expect(replace).toBeVisible();
      await page.screenshot({ path: `${DIR}/letter-menu-${width}.png` });
      await replace.click();
      const dialog = page.getByRole("alertdialog", { name: "Replace this cover letter?" });
      await expect(dialog).toBeVisible();
      await page.screenshot({ path: `${DIR}/letter-replace-${width}.png` });
      partial = width === 1280;
      await dialog.getByRole("button", { name: partial ? "Replace it" : "Keep my letter" }).click();
      await expect(dialog).toBeHidden();
    }
    await expect(card.getByText(/some parts from the free template/)).toBeVisible();
    await shoot("partial");
    expectClientError(422, api + "/pdf");
    await page.route("**" + api + "/pdf?*", route => route.fulfill({ status: 422, json: { error: "Too long for one page — shorten a paragraph" } }));
    await card.getByRole("button", { name: "Download PDF" }).click();
    await expect(card.getByRole("alert")).toContainText("Too long for one page");
    await expect(card.getByRole("button", { name: "Download Word (.docx)" })).toBeEnabled();
    await shoot("overflow");
  });
});
