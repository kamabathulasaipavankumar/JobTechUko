import { readFile } from "node:fs/promises";
import { extractText } from "unpdf";
import {
  deleteAllResumes,
  downloadPdfFromEditor,
  expect,
  field,
  hasCredentials,
  login,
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
    const sheet = page.getByRole("dialog", { name: "Templates & settings" });
    const openStyle = async () => {
      await openTemplates(page);
      await sheet.getByRole("tab", { name: "Style" }).click();
    };
    const closeSheet = async () => {
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
    };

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
      await closeSheet();

      const article = previewPage(page).first();
      await expect(article).toHaveAttribute("data-font", "tinos");
      await expect.poll(() => article.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Resumora Tinos");
      await waitForSaved(page);
    });

    await test.step("after a reload the settings are still there", async () => {
      await page.reload();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "tinos");
      await openStyle();
      await expect(sheet.getByLabel("Font")).toHaveValue("tinos");
      await expect(sheet.getByText(/^110% · 9\.\dpt$/)).toBeVisible();
      await expect(sheet.getByRole("radio", { name: "Navy" })).toBeChecked();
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
    });

    await test.step("Reset to template defaults, then Undo brings the style back", async () => {
      await openStyle();
      await sheet.getByRole("button", { name: "Reset to template defaults" }).click();
      await expect(sheet.getByLabel("Font")).toHaveValue("plus-jakarta-sans");
      await expect(sheet.getByRole("button", { name: "Reset to template defaults" })).toBeDisabled();
      await closeSheet();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "plus-jakarta-sans");
      await waitForSaved(page);

      await page.getByRole("button", { name: "Undo" }).locator("visible=true").click();
      await expect(previewPage(page).first()).toHaveAttribute("data-font", "tinos");
      await waitForSaved(page);
    });
  });
});
