import { deleteAllResumes, expect, field, hasCredentials, login, openMode, seedTailorResume, skipTourIfShown, test } from "./fixtures";

const dir = process.env.SCREENSHOTS_DIR;
test.describe("Click to find screenshots", () => {
  test.use({ hasTouch: true });
  test.skip(!hasCredentials || !dir, "Needs local account and SCREENSHOTS_DIR");
  test.afterAll(async ({browser}) => deleteAllResumes(browser));

  test("hover, keyboard, form and phone", async ({page}) => {
    const shot = (state:string) => page.screenshot({path:dir + "/find-" + state + ".png"});
    await page.setViewportSize({width:1280,height:900});
    await login(page);
    await skipTourIfShown(page);
    await seedTailorResume(page);
    const paper = page.locator("[data-preview-page]");
    const name = paper.locator('[data-find="personal::fullName"]');
    await name.hover();
    await shot("1280-hover");
    await page.mouse.move(0,0);
    await page.keyboard.press("Tab");
    await paper.focus();
    await page.keyboard.press("ArrowRight");
    await expect(paper.locator('[data-find="personal::headline"]')).toHaveAttribute("data-find-current","");
    await shot("1280-keyboard");
    await page.keyboard.press("Enter");
    await expect(field(page,"Headline")).toBeFocused();
    await shot("1280-highlight");
    await page.setViewportSize({width:375,height:812});
    await openMode(page,"Preview");
    await name.tap();
    await expect(field(page,"Full name")).toBeFocused();
    await shot("375-edit");
  });
});
