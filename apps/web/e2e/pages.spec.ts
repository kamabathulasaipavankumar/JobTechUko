import { extractText } from "unpdf";
import type { Page } from "@playwright/test";
import {
  chooseTemplate,
  deleteAllResumes,
  downloadPdfFromEditor,
  expect,
  field,
  hasCredentials,
  login,
  openSection,
  previewPage,
  skipTourIfShown,
  test,
  waitForSaved,
  newResume,
} from "./fixtures";

/**
 * Multi-page resumes: the preview shows separate A4 pages, and the downloaded
 * PDF holds the same content on each page (the editor sends the preview's page
 * breaks with the download).
 */
test.describe("multi-page resumes", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  const bullets = (n: number) =>
    Array.from(
      { length: 8 },
      (_, j) =>
        `Built feature ${n}.${j + 1} of the placement portal: wrote the API in Node.js and Express, the PostgreSQL queries behind it, ` +
        `unit tests for the edge cases, and a short guide so the next intern could pick it up without help from the team.`,
    );

  /** Pastes several lines into the focused bullet field (it adds one bullet per line). */
  async function pasteLines(page: Page, lines: string[]) {
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      document.activeElement?.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
    }, lines.join("\n"));
  }

  /** First line of text of a block, without bullet glyphs (what a PDF page starts with). */
  const plain = (text: string) => text.replace(/[•▪–·]/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

  test("a two-page resume: two A4 pages in the preview, and the PDF has the same pages", async ({ page }) => {
    await test.step("create a resume with three long internships", async () => {
      await login(page);
      await skipTourIfShown(page);
      await newResume(page);
      await page.waitForURL(/\/resume\/[0-9a-f-]{36}/);
      // These 24 bullets span two pages in Classic but fit on one in First Step.
      await chooseTemplate(page, "Classic");
      await expect(previewPage(page).first()).toHaveAttribute("data-template", "classic");
      await field(page, "Full name").fill("Kavya Reddy");
      await openSection(page, "Experience");
      for (let i = 1; i <= 3; i++) {
        await page.getByRole("button", { name: "Add experience" }).click();
        await field(page, "Role").last().fill(`Software Engineering Intern ${i}`);
        await field(page, "Organization").last().fill(`Example Technologies ${i} Pvt. Ltd.`);
        await page.getByRole("button", { name: "Add bullet" }).locator("visible=true").last().click();
        await pasteLines(page, bullets(i));
      }
      await page.keyboard.press("Tab");
      await waitForSaved(page);
    });

    const pages = previewPage(page);
    const firstLines: string[] = [];

    await test.step("the preview shows two separate A4 pages, labelled, with the page count", async () => {
      const preview = page.getByRole("region", { name: "Resume preview" });
      await expect(pages).toHaveCount(2);
      await expect(preview.getByText("2 pages", { exact: true })).toBeVisible();
      await expect(preview.getByText("Page 1 of 2")).toBeVisible();
      await expect(preview.getByText("Page 2 of 2")).toBeVisible();
      for (let i = 0; i < 2; i++) {
        const box = await pages.nth(i).boundingBox();
        expect(box!.height / box!.width, "A4 proportions").toBeCloseTo(1123 / 794, 1);
        firstLines.push(plain(await pages.nth(i).locator("[data-block]").first().innerText()));
      }
      // Page 2 doesn't start with a section title alone.
      expect(firstLines[1]).not.toBe("experience");
    });

    await test.step("download: the PDF has the same two pages, each starting where the preview's does", async () => {
      const download = await downloadPdfFromEditor(page);
      const path = test.info().outputPath("two-pages.pdf");
      await download.saveAs(path);
      const { readFile } = await import("node:fs/promises");
      const { text, totalPages } = await extractText(new Uint8Array(await readFile(path)), { mergePages: false });
      expect(totalPages).toBe(2);
      text.forEach((pageText, i) => expect(plain(pageText).startsWith(firstLines[i]!.slice(0, 40)), `page ${i + 1}`).toBe(true));
      expect(plain(text[1]!)).toContain("built feature 3.8");
    });
  });
});
