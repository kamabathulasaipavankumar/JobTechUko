import {
  chooseTemplate, deleteAllResumes, downloadedPdfText, downloadPdfFromEditor, expect, field, hasCredentials,
  login, newResume, openMode, openSection, skipTourIfShown, test, waitForSaved,
} from "./fixtures";

test.describe("Click to find", () => {
  test.use({ hasTouch: true });
  test.skip(!hasCredentials, "Needs the local E2E account");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("inline typing, history, saved PDF and device preference", async ({page}) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    const toggle = page.getByRole("switch", {name:"Edit on the page"});
    const paper = page.locator("[data-preview-page]");
    const input = page.locator("[data-inline-input]");
    const name = paper.locator('[data-find="personal::fullName"]');
    await expect(toggle).not.toBeChecked();
    await field(page, "Headline").fill("Junior developer");
    await openSection(page, "Summary");
    await field(page, "Professional summary").fill("First summary.");
    await waitForSaved(page);
    await page.reload();
    await toggle.focus();
    await page.keyboard.press("Space");
    await expect(toggle).toBeChecked();
    await page.getByRole("button", { name: "Zoom in", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(paper).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await expect(input).toHaveAccessibleName("Edit full name on the page");
    await page.keyboard.type("Asha Example");
    await expect(name).toHaveText("Asha Example");
    await expect(name).toHaveAttribute("aria-hidden","true");
    await page.keyboard.press("Tab");
    await expect(input).toHaveAccessibleName("Edit headline on the page");
    await page.keyboard.press("Shift+Tab");
    await expect(input).toHaveValue("Asha Example");
    await page.keyboard.press("Enter");
    await expect(paper).toBeFocused();
    await openSection(page, "Basics");
    await expect(field(page,"Full name")).toHaveValue("Asha Example");
    await page.getByRole("button",{name:"Undo",exact:true}).click();
    await expect(name).not.toHaveText("Asha Example");
    await page.getByRole("button",{name:"Redo",exact:true}).click();
    await expect(field(page,"Full name")).toHaveValue("Asha Example");
    await field(page, "Headline").fill("Application developer");
    await paper.locator('[data-find="personal::headline"]').click();
    await expect(input).toHaveValue("Application developer");
    await page.keyboard.press("Escape");

    const summary = paper.locator('[data-find="summary::summary"]');
    await summary.click();
    await input.fill("Student developer.");
    const original = await input.elementHandle();
    await input.evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(2, 7));
    await page.getByRole("button", {name:"Zoom in", exact:true}).click();
    await expect(input).toBeFocused();
    expect(await input.evaluate((el, old) => el === old, original)).toBe(true);
    expect(await input.evaluate(el => {
      const area = el as HTMLTextAreaElement;
      return [area.selectionStart, area.selectionEnd];
    })).toEqual([2, 7]);
    await page.getByRole("button", {name:"Zoom out", exact:true}).click();
    await input.press("End");
    await input.press("Enter");
    await page.keyboard.type("Built a campus tool.");
    await expect(input).toHaveValue("Student developer.\nBuilt a campus tool.");
    await input.press("Control+z");
    await expect(input).toHaveValue("First summary.");
    await input.press("Control+Shift+z");
    await expect(input).toHaveValue("Student developer.\nBuilt a campus tool.");
    await expect(input).toBeFocused();
    await input.press("Control+Enter");
    await waitForSaved(page);
    await page.reload();
    await expect(toggle).toBeChecked();
    await expect(summary).toContainText("Built a campus tool.");
    const { text } = await downloadedPdfText(await downloadPdfFromEditor(page), test.info().outputPath("inline.pdf"));
    expect(text).toContain("Asha Example");
    expect(text).toContain("Application developer");
    expect(text).toContain("Built a campus tool.");
    expect(text).not.toMatch(/data-find|data-inline|Edit on the page/);

    await name.click();
    await input.fill("");
    await expect(input).toHaveAttribute("aria-invalid","true");
    await input.press("Escape");
    await expect(name).toHaveText("Asha Example");
    await paper.locator('[data-find="personal::email"]').click();
    await expect(page.locator("#basics-email")).toBeFocused();
    await expect(input).toHaveCount(0);
    await page.setViewportSize({width:375,height:812});
    await openMode(page,"Preview");
    await expect(toggle).toHaveCount(0);
    await name.tap();
    await expect(input).toHaveCount(0);
    await expect(field(page,"Full name")).toBeFocused();
  });

  test("heading overrides and reordered roles survive switching templates, reload and PDF", async ({page}) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    await field(page, "Full name").fill("Kavya Reddy");
    await openSection(page, "Experience");
    for (const role of ["Analyst", "Developer"]) {
      await page.getByRole("button", {name:"Add experience"}).click();
      await field(page, "Type of work").last().selectOption("Full-time");
      await field(page, "Role").last().fill(role);
      await field(page, "Organization").last().fill(role + " Studio");
    }
    await waitForSaved(page);
    await page.getByRole("switch", {name:"Edit on the page"}).click();
    const heading = page.locator('[data-find="experience::heading"]');
    const input = page.locator("[data-inline-input]");
    const original = await heading.textContent();
    await heading.click();
    await input.fill("[Invalid]");
    await expect(input).toHaveAttribute("aria-invalid","true");
    await input.fill("Work history");
    await input.press("Enter");
    await expect(heading).toHaveText("Work history");
    await heading.click();
    await expect(input).toHaveValue("Work history");
    await page.getByRole("button",{name:"Use default",exact:true}).click();
    await expect(heading).toHaveText(original!);
    await page.getByRole("button",{name:/Move .*Developer.* up/}).click();
    const roles = page.locator('[data-find^="experience:"][data-find$=":role"]');
    await expect(roles.first()).toHaveText("Developer");
    const sibling = page.locator('[data-action="toggle"]').filter({hasText:"Analyst Studio"});
    await sibling.click();
    await roles.first().click();
    await input.fill("Platform engineer");
    await expect(field(page,"Role").first()).toHaveValue("Platform engineer");
    await input.press("Control+z");
    await expect(input).toHaveValue("Developer");
    await input.press("Control+y");
    await expect(input).toHaveValue("Platform engineer");
    await expect(sibling).toHaveAttribute("aria-expanded","false");
    await chooseTemplate(page,"Modern");
    await expect(input).toHaveCount(0);
    await waitForSaved(page);
    await page.reload();
    await expect(roles).toHaveText(["Platform engineer","Analyst"]);
    const {text} = await downloadedPdfText(await downloadPdfFromEditor(page), test.info().outputPath("role.pdf"));
    expect(text).toContain("Platform engineer");
    expect(text).toContain("Developer Studio");

    await openSection(page, "Experience");
    const invalid = field(page, "Organization").last();
    await invalid.fill("");
    await roles.first().click();
    await expect(input).toHaveCount(0);
    await expect(invalid).toBeFocused();
    await expect(invalid).toHaveValue("");
    await invalid.fill("Analyst Lab");
    await waitForSaved(page);
    await page.reload();
    await expect(page.locator('[data-find^="experience:"][data-find$=":organization"]').last()).toHaveText("Analyst Lab");
  });

  test("bullet insertion, explicit removal and history preserve the printed PDF order", async ({page}) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    await field(page, "Full name").fill("Example Student");
    await openSection(page, "Projects");
    await page.getByRole("button",{name:"Add project"}).click();
    await field(page, "Project name").fill("Campus portal");
    await page.getByRole("switch",{name:"Edit on the page"}).click();
    const preview = page.getByRole("region",{name:"Resume preview"});
    const input = preview.locator("[data-inline-input]");
    const lines = preview.locator('[data-find*=":bullets:"]');
    const add = preview.getByRole("button",{name:"Add bullet",exact:true});
    const remove = preview.getByRole("button",{name:"Remove bullet",exact:true});
    const undo = preview.getByRole("button",{name:"Undo",exact:true});
    const redo = preview.getByRole("button",{name:"Redo",exact:true});
    await preview.locator('[data-find$=":name"]').first().click();
    await add.click();
    await expect(input).toHaveValue("");
    await input.press("Escape");
    await expect(lines).toHaveCount(0);
    await preview.locator('[data-find$=":name"]').first().click();
    await add.click();
    await input.fill("Built the portal");
    await input.press("End");
    await input.press("Enter");
    await input.pressSequentially("Tested the workflow");
    await input.press("Escape");
    await undo.click();
    await expect(lines).toHaveText(["Built the portal"]);
    await redo.click();
    await expect(lines).toHaveText(["Built the portal","Tested the workflow"]);
    await lines.last().click();
    await input.fill("");
    await input.blur();
    await expect(input).toBeFocused();
    await expect(preview.getByText("Bullet is empty — type or remove it")).toBeVisible();
    await input.fill("Verified the workflow");
    await input.press("Control+z");
    await expect(lines.last()).toHaveText("Tested the workflow");
    await redo.click();
    await expect(lines.last()).toHaveText("Verified the workflow");
    await lines.first().click();
    await remove.click();
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Verified the workflow");
    await remove.click();
    await expect(add).toBeFocused();
    await undo.click();
    await expect(lines).toHaveText(["Verified the workflow"]);
    await redo.click();
    await expect(lines).toHaveCount(0);
    await undo.click();
    await undo.click();
    await expect(lines).toHaveText(["Built the portal","Verified the workflow"]);
    await waitForSaved(page);
    await page.reload();
    await expect(lines).toHaveText(["Built the portal","Verified the workflow"]);
    const {text} = await downloadedPdfText(await downloadPdfFromEditor(page), test.info().outputPath("bullets.pdf"));
    expect(text).toMatch(/Built the portal.*Verified the workflow/);
    expect(text).not.toMatch(/Add bullet|Remove bullet|Cancel new bullet|data-find|\u200b/);
  });

  test("jump to exact fields without changing history or PDF text", async ({page}) => {
    await login(page);
    await skipTourIfShown(page);
    await newResume(page);
    await field(page, "Full name").fill("Kavya Reddy");
    await field(page, "Headline").fill("Software developer");
    await openSection(page, "Experience");
    for (let i = 0; i < 3; i++) {
      await page.getByRole("button", {name:"Add experience"}).click();
      await field(page, "Type of work").last().selectOption("Full-time");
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
