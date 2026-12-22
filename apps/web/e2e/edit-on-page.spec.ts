import {
  deleteAllResumes, downloadedPdfText, downloadPdfFromEditor, expect, field, hasCredentials,
  login, newResume, openMode, openSection, skipTourIfShown, test, waitForSaved,
} from "./fixtures";

test.describe("Click to find", () => {
  test.use({ hasTouch: true });
  test.skip(!hasCredentials, "Needs the local E2E account");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("jump to exact fields without changing history or PDF text", async ({page}) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    await field(page, "Full name").fill("Kavya Reddy");
    await field(page, "Headline").fill("Software developer");
    await openSection(page, "Experience");
    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", {name:"Add experience"}).click();
      await field(page, "Role").last().fill("Developer " + (i+1));
      await field(page, "Organization").last().fill("Example Studio");
      await page.locator("#experience-items-" + i + "-dates-start").fill("2025-01");
      await page.getByRole("button", {name:"Add bullet"}).last().click();
      await field(page, "Bullet 1").last().fill("Tested module " + (i+1));
    }
    await page.keyboard.press("Tab");
    await waitForSaved(page);
    await page.reload();
    const row = page.locator('[data-action="toggle"]').filter({hasText:"Developer 2"});
    await expect(row).toHaveAttribute("aria-expanded", "false");
    const pdf = async (name: string) => downloadedPdfText(await downloadPdfFromEditor(page), test.info().outputPath(name));
    const before = await pdf("before.pdf");
    expect(before.text).toContain("Tested module 2");
    expect(before.text).not.toContain("data-find");

    const paper = page.locator("[data-preview-page]");
    const name = paper.locator('[data-find="personal::fullName"]');
    // Compare unscaled block metrics, independent of preview zoom.
    const sizes = () => paper.locator("[data-block]").evaluateAll(blocks =>
      blocks.map(block => [block.clientWidth, block.clientHeight]));
    const editSizes = await sizes();
    await openMode(page, "Analysis");
    await expect(paper.locator("[data-find]")).toHaveCount(0);
    expect(await sizes()).toEqual(editSizes);
    await openMode(page, "Edit");

    await name.evaluate(node => {
      const selection = window.getSelection()!;
      selection.selectAllChildren(node);
      (node as HTMLElement).click();
    });
    await expect(row).toBeVisible();
    await page.evaluate(() => window.getSelection()?.removeAllRanges());
    await name.click();
    await expect(field(page, "Full name")).toBeFocused();
    await paper.getByText("Tested module 2", {exact:true}).click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#experience-items-1-bullets-0")).toBeFocused();
    await paper.locator('[data-find$=":dates"]').nth(1).click();
    await expect(page.locator("#experience-items-1-dates-start")).toBeFocused();

    // Reach the paper through the tab order, not a click.
    await page.getByRole("button", {name: "Zoom in", exact:true}).focus();
    await page.keyboard.press("Tab");
    await expect(paper).toBeFocused();
    await expect(name).toHaveAttribute("data-find-current", "");
    await page.keyboard.press("ArrowRight");
    await expect(paper.locator("[data-find-current]")).toHaveText("Software developer");
    await page.keyboard.press("Enter");
    await expect(field(page, "Headline")).toBeFocused();
    await expect(page.getByRole("button", {name:"Undo",exact:true})).toBeDisabled();
    expect(await pdf("after.pdf")).toEqual(before);

    await page.setViewportSize({width:375,height:812});
    await openMode(page, "Preview");
    await name.tap();
    await expect(page.getByRole("tab",{name:"Edit",exact:true})).toHaveAttribute("aria-selected","true");
    await expect(field(page, "Full name")).toBeFocused();
  });
});
