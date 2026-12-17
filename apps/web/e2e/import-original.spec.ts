import { getDocumentProxy } from "unpdf";
import { layoutPdf } from "../test/fixtures/import/fixtures";
import {
  chooseTemplate,
  deleteAllResumes,
  downloadPdfFromEditor,
  downloadedPdfText,
  expect,
  field,
  hasCredentials,
  importPdfToReview,
  login,
  openTemplates,
  closeTemplates,
  previewPage,
  skipTourIfShown,
  test,
  waitForSaved,
} from "./fixtures";

/**
 * "Your original layout" (import-layout Phase 5): a synthetic campus-style PDF
 * (centred name, Title Case black headings with rules, Arimo-like font,
 * renamed sections, skills before experience) is imported with the fake AI.
 * The review and the editor start on the detected layout; another template and
 * back, undo/redo, a reload and the PDF keep it.
 */
test.describe("your original layout", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("import a PDF → original layout selected → switch → back → reload → PDF", async ({ page }) => {
    test.setTimeout(180_000);
    const preview = () => previewPage(page).first();
    const original = () => page.getByRole("radio", { name: "Your original layout", exact: true }).locator("visible=true");
    /** The detected layout in the preview: First Step with the PDF's font, titles and order. */
    const showsOriginal = async () => {
      await expect(preview()).toHaveAttribute("data-template", "first-step");
      await expect(preview()).toHaveAttribute("data-font", "arimo");
      await expect(preview()).toContainText("Professional Experience");
      const text = (await preview().textContent()) ?? "";
      expect(text.indexOf("Technical Skills")).toBeLessThan(text.indexOf("Professional Experience"));
      expect(text.indexOf("Academic Projects")).toBeLessThan(text.indexOf("Education"));
      const name = preview().getByText("Demo Student", { exact: true }).first();
      expect(await name.evaluate((el) => getComputedStyle(el).textAlign)).toBe("center");
    };
    const showsClassic = async () => {
      await expect(preview()).toHaveAttribute("data-template", "classic");
      await expect(preview()).not.toContainText("Professional Experience");
    };

    await test.step("the review screen detects the layout and selects it", async () => {
      await login(page);
      await skipTourIfShown(page);
      await importPdfToReview(page, layoutPdf("campus"));
      await expect(page.getByText("Your original layout was detected")).toBeVisible();
      await expect(page.getByRole("group", { name: "From your PDF" })).toBeVisible();
      await expect(original()).toBeChecked();
      await field(page, "Resume title").fill("Original layout");
      await page.getByRole("button", { name: "Create resume" }).click();
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
    });

    await test.step("the editor opens in the original layout", async () => {
      await expect(page.getByRole("heading", { level: 1, name: "Original layout" })).toBeVisible();
      await showsOriginal();
      await openTemplates(page);
      await expect(original()).toBeChecked();
      await closeTemplates(page);
    });

    await test.step("another template, then undo and redo", async () => {
      await chooseTemplate(page, "Classic");
      await showsClassic();
      await page.getByRole("button", { name: "Undo" }).locator("visible=true").click();
      await showsOriginal();
      await page.getByRole("button", { name: "Redo" }).locator("visible=true").click();
      await showsClassic();
    });

    await test.step("choosing it again restores the detected layout", async () => {
      await chooseTemplate(page, "Your original layout");
      await showsOriginal();
      await waitForSaved(page);
    });

    await test.step("a reload keeps it", async () => {
      await page.reload();
      await showsOriginal();
      await openTemplates(page);
      await expect(original()).toBeChecked();
      await closeTemplates(page);
    });

    await test.step("the PDF has the detected titles, order and centred name", async () => {
      const pdf = await downloadPdfFromEditor(page);
      const path = test.info().outputPath("original-layout.pdf");
      const { text } = await downloadedPdfText(pdf, path);
      for (const title of ["Technical Skills", "Professional Experience", "Academic Projects"]) expect(text).toContain(title);
      expect(text.indexOf("Technical Skills")).toBeLessThan(text.indexOf("Professional Experience"));
      expect(text.indexOf("Academic Projects")).toBeLessThan(text.indexOf("Education"));
      const { readFile } = await import("node:fs/promises");
      const doc = await getDocumentProxy(new Uint8Array(await readFile(path)));
      const items = (await (await doc.getPage(1)).getTextContent()).items as { str: string; transform: number[]; width: number }[];
      const name = items.find((i) => i.str.includes("Demo Student"));
      expect(name).toBeDefined();
      expect(Math.abs(name!.transform[4]! + name!.width / 2 - 595.28 / 2)).toBeLessThan(40);
    });
  });
});
