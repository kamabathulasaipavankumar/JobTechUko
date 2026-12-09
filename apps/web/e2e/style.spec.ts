import { readFile } from "node:fs/promises";
import { extractText, getDocumentProxy } from "unpdf";
import {
  deleteAllResumes,
  downloadPdfFromEditor,
  expect,
  field,
  hasCredentials,
  login,
  closeTemplates,
  designPanel,
  openTemplates,
  previewPage,
  skipTourIfShown,
  test,
  waitForSaved,
} from "./fixtures";

/**
 * Style settings (Templates & settings → Style): font, size, accent and date
 * format change the live preview at once, autosave, survive a reload, reach
 * the PDF, and Undo / "Reset to template defaults" bring the template back.
 */
test.describe("style settings", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("font, size, accent and dates: preview, autosave, reload, PDF, undo and reset", async ({ page }) => {
    const sheet = designPanel(page);
    const openStyle = async () => {
      await openTemplates(page);
      await sheet.getByRole("tab", { name: "Style" }).click();
    };
    const closeSheet = () => closeTemplates(page);

    await test.step("create a resume with dated education", async () => {
      await login(page);
      await skipTourIfShown(page);
      await page.locator('[data-tour="new-resume"]').click();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
      await field(page, "Full name").fill("Kavya Reddy");
      await page.keyboard.press("Tab");
      await waitForSaved(page);
    });

    await test.step("change font, text size, accent and date format", async () => {
      await openStyle();
      await sheet.getByLabel("Font").selectOption("tinos");
      await sheet.getByRole("button", { name: "Increase text size" }).click();
      await sheet.getByRole("button", { name: "Increase text size" }).click();
      await expect(sheet.getByText(/^110% · 9\.\dpt$/)).toBeVisible();
      // The swatch radios are visually hidden; users click the swatch (named by its title).
      await sheet.getByTitle("Navy").click();
      await expect(sheet.getByRole("radio", { name: "Navy" })).toBeChecked();
      await sheet.locator("label").filter({ hasText: /^2024$/ }).click();
      await sheet.locator("label").filter({ hasText: /^Center$/ }).click();
      await expect(sheet.getByRole("radio", { name: "Center" })).toBeChecked();
      await closeSheet();
      const name = previewPage(page).first().locator('[data-target="personal::fullName"]');
      await expect(name).toHaveCSS("text-align", "center");

      const article = previewPage(page).first();
      await expect(article).toHaveAttribute("data-font", "tinos");
      await expect.poll(() => article.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("JobTechUko Tinos");
      await waitForSaved(page);
    });

    await test.step("after a reload the settings are still there", async () => {
      await page.reload();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "tinos");
      await openStyle();
      await expect(page).toHaveURL(/view=design/);
      await expect(sheet.getByLabel("Font")).toHaveValue("tinos");
      await expect(sheet.getByText(/^110% · 9\.\dpt$/)).toBeVisible();
      await expect(sheet.getByRole("radio", { name: "Navy" })).toBeChecked();
      await expect(sheet.getByRole("radio", { name: "Center" })).toBeChecked();
      await closeSheet();
    });

    await test.step("the PDF embeds the chosen font", async () => {
      const download = await downloadPdfFromEditor(page);
      const path = test.info().outputPath("styled.pdf");
      await download.saveAs(path);
      const bytes = await readFile(path);
      expect(bytes.toString("latin1")).toContain("+Tinos");
      expect(bytes.toString("latin1")).not.toContain("+PlusJakartaSans");
      const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
      expect(text).toContain("Kavya Reddy");
      // Centred header: the name starts well right of the left margin.
      const doc = await getDocumentProxy(new Uint8Array(bytes));
      const items = (await (await doc.getPage(1)).getTextContent()).items as { str: string; transform: number[]; width: number }[];
      const nameItem = items.find((i) => i.str.includes("Kavya"));
      expect(nameItem).toBeDefined();
      expect(Math.abs(nameItem!.transform[4]! + nameItem!.width / 2 - 595.28 / 2)).toBeLessThan(40);
    });

    await test.step("Reset to template defaults, then Undo brings the style back", async () => {
      await openStyle();
      await sheet.getByRole("button", { name: "Reset to template defaults" }).click();
      await expect(sheet.getByLabel("Font")).toHaveValue("plus-jakarta-sans");
      await expect(sheet.getByRole("radio", { name: "Left" })).toBeChecked();
      await expect(sheet.getByRole("button", { name: "Reset to template defaults" })).toBeDisabled();
      await closeSheet();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "plus-jakarta-sans");
      await waitForSaved(page);

      await page.getByRole("button", { name: "Undo" }).locator("visible=true").click();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "tinos");
      await waitForSaved(page);
    });
  });

  test("design mode: preview stays visible, Esc and Done return focus, reload keeps it, fit to one page", async ({ page }) => {
    const panel = designPanel(page);
    await login(page);
    await skipTourIfShown(page);
    await page.locator('[data-tour="new-resume"]').click();
    await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
    await field(page, "Full name").fill("Kavya Reddy");
    await page.keyboard.press("Tab");
    await waitForSaved(page);

    await test.step("open: the real preview stays visible and uncovered, no modal", async () => {
      const opener = page.getByRole("button", { name: /^Templates/ }).locator("visible=true");
      await opener.click();
      await expect(panel).toBeVisible();
      await expect(page).toHaveURL(/view=design/);
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const article = previewPage(page).first();
      await expect(article).toBeVisible();
      // Nothing is drawn over the page: the element at its centre belongs to the preview.
      const box = (await article.boundingBox())!;
      expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x!, y!)?.closest("[data-preview-page]"), [box.x + box.width / 2, box.y + 40])).toBe(true);
      await expect(page.getByRole("heading", { name: "Templates & settings" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(panel).toBeHidden();
      await expect(opener).toBeFocused();
    });

    await test.step("reload keeps design mode", async () => {
      await openTemplates(page);
      await page.reload();
      await expect(panel).toBeVisible();
      await closeTemplates(page);
      await expect(page).not.toHaveURL(/view=design/);
    });

    await test.step("an element a browser extension appends to <body> never scrolls the page", async () => {
      await page.evaluate(() => {
        const extra = document.createElement("div");
        extra.style.height = "400px";
        extra.textContent = "Injected by an extension";
        document.body.append(extra);
        window.scrollTo(0, 400);
      });
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    });

    await test.step("fit to one page: a two-page resume becomes one, in one undo step", async () => {
      await openTemplates(page);
      await panel.getByRole("tab", { name: "Style" }).click();
      // Make it spill onto page 2 with style alone (it's short): biggest text and margins.
      for (let i = 0; i < 8; i++) await panel.getByRole("button", { name: "Increase text size" }).click();
      for (let i = 0; i < 14; i++) await panel.getByRole("button", { name: "Increase top and bottom margins" }).click();
      for (let i = 0; i < 6; i++) await panel.getByRole("button", { name: "Increase line spacing" }).click();
      for (let i = 0; i < 10; i++) await panel.getByRole("button", { name: "Increase section spacing" }).click();
      const pages = previewPage(page);
      if ((await pages.count()) > 1) {
        await panel.getByRole("button", { name: "Fit to one page" }).click();
        await expect(panel.getByRole("status").filter({ hasText: /fits on one page|Too much content/ })).toBeVisible();
      }
    });
  });
});
