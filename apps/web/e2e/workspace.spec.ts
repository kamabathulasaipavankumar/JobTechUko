import {
  chooseTemplate,
  seedTailorResume,
  downloadPdfFromEditor,
  downloadedPdfText,
  deleteAllResumes,
  expect,
  chooseMenuItem,
  field,
  hasCredentials,
  login,
  openMode,
  openSection,
  previewPage,
  skipTourIfShown,
  test,
  waitForSaved,
  newResume as createBlankResume,
  expectOfflineRequests,
} from "./fixtures";
import type { Page } from "@playwright/test";

/**
 * The editor workspace (Step 2.4b): inline rename, document undo/redo (buttons
 * and Ctrl+Z outside fields; the field's own undo inside them), and the phone
 * layout (bottom tabs, Preview tab, 44px targets, no sideways scroll).
 */
test.describe("editor workspace", () => {
  test.skip(!hasCredentials, "Set E2E_EMAIL and E2E_PASSWORD in apps/web/.env.test.local (see .env.test.example).");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  async function newResume(page: Page) {
    await login(page);
    await skipTourIfShown(page);
    await createBlankResume(page);
    await expect(page.getByRole("heading", { level: 2, name: "Basics" })).toBeVisible();
  }

  test("rename inline, then undo and redo typing and a template change", async ({ page }) => {
    const SUMMARY = "Final-year IT student who builds web apps for campus groups.";
    const summary = () => field(page, "Professional summary");
    const preview = () => page.getByRole("region", { name: "Resume preview" });

    await test.step("open a new resume", async () => newResume(page));

    await test.step("rename it from the top bar (Esc cancels, Enter saves, it persists)", async () => {
      await page.getByRole("button", { name: "Rename resume" }).click();
      await field(page, "Resume title").fill("Should not stick");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Untitled resume");

      await page.getByRole("button", { name: "Rename resume" }).click();
      await field(page, "Resume title").fill("Campus placements 2027");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Campus placements 2027");
      await expect(page.getByRole("button", { name: "Rename resume" })).toBeFocused();
    });

    const undo = page.getByRole("button", { name: "Undo", exact: true });
    const redo = page.getByRole("button", { name: "Redo", exact: true });

    await test.step("type a summary: it shows in the preview and saves", async () => {
      await expect(undo).toBeDisabled(); // opening a resume (and renaming it) isn't a document change
      await openSection(page, "Summary");
      await summary().fill(SUMMARY);
      await summary().blur();
      await waitForSaved(page);
      await expect(preview()).toContainText(SUMMARY);
    });

    await test.step("Undo removes the typing (form and preview); Redo brings it back", async () => {
      await undo.click();
      await expect(summary()).toHaveValue("");
      await expect(preview()).not.toContainText(SUMMARY);
      await expect(redo).toBeEnabled();
      await redo.click();
      await expect(summary()).toHaveValue(SUMMARY);
      await expect(preview()).toContainText(SUMMARY);
    });

    await test.step("Ctrl+Z / Ctrl+Shift+Z outside a field do the same", async () => {
      await page.locator("#editor-section-heading").focus();
      await page.keyboard.press("Control+z");
      await expect(summary()).toHaveValue("");
      await page.keyboard.press("Control+Shift+z");
      await expect(summary()).toHaveValue(SUMMARY);
    });

    await test.step("inside a field, Ctrl+Z is the field's own undo, not the document's", async () => {
      await openSection(page, "Basics");
      await field(page, "Headline").click();
      await page.keyboard.press("Control+z");
      await expect(preview()).toContainText(SUMMARY);
    });

    await test.step("a template change is one undo step, and the undone state is what gets saved", async () => {
      await chooseTemplate(page, "Modern");
      await expect(previewPage(page)).toHaveAttribute("data-template", "modern");
      await undo.click();
      await expect(previewPage(page)).toHaveAttribute("data-template", "first-step");
      await expect(preview()).toContainText(SUMMARY); // undo removed only the template change
      await waitForSaved(page);
      await page.reload();
      await expect(previewPage(page)).toHaveAttribute("data-template", "first-step");
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Campus placements 2027");
      await expect(preview()).toContainText(SUMMARY);
    });
  });

  test("Report a bug: an empty message is refused, a real one is sent", async ({ page }) => {
    await test.step("open a new resume", async () => newResume(page));
    const dialog = page.getByRole("dialog", { name: "Report a bug" });
    const message = dialog.getByLabel("What happened?");

    await test.step("the side tab opens the dialog with the privacy hint", async () => {
      const tab = page.getByRole("button", { name: "Report a bug" });
      const box = await tab.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      await tab.click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText("Don't include passwords.");
    });

    await test.step("an empty message shows an error under the field and isn't sent", async () => {
      await dialog.getByRole("button", { name: "Send report" }).click();
      await expect(dialog.getByText("Tell us a little more (at least 5 characters).")).toBeVisible();
      await expect(message).toHaveAttribute("aria-invalid", "true");
      await expect(message).toBeFocused();
    });

    await test.step("a real message is sent: toast, dialog closes", async () => {
      // Messages from e2e always start with [e2e], so they're easy to filter out of the feedback table.
      await message.fill("[e2e] Workspace feedback test: please ignore.");
      await expect(message).not.toHaveAttribute("aria-invalid");
      await dialog.getByRole("button", { name: "Send report" }).click();
      await expect(page.getByText("Thanks! Your report was sent.")).toBeVisible();
      await expect(dialog).toBeHidden();
    });
  });

  test("section order follows drag and keyboard moves through history, reload and PDF", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await login(page);
    await skipTourIfShown(page);
    await seedTailorResume(page);
    await chooseTemplate(page, "Classic");
    await waitForSaved(page);
    const nav = page.getByRole("navigation", { name: "Resume sections" });
    const first = nav.getByRole("link").nth(1);
    const shot = async (width: number) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await test.info().attach(`section-order-${width}`, { body: await page.screenshot({ animations: "disabled" }), contentType: "image/png" });
    };
    await openSection(page, "Summary");
    await expect(first).toContainText("Summary");
    await nav.getByTitle("Drag Projects to reorder").dragTo(first);
    await expect(first).toContainText("Projects");
    await expect(previewPage(page)).toContainText(/CampusConnect[\s\S]*Final-year student who builds/);
    expect(await nav.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    const steps = page.getByRole("navigation", { name: "Section steps" });
    await expect(steps.getByRole("button", { name: "Previous Projects" })).toBeVisible();
    await expect(steps.getByRole("button", { name: "Next Experience" })).toBeVisible();
    await shot(1280);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(first).toContainText("Summary");
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await expect(first).toContainText("Projects");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await nav.getByRole("button", { name: "Reorder" }).press("Enter");
    await nav.getByRole("button", { name: "Move Experience up" }).press("Enter");
    await expect(nav.getByRole("link").nth(2)).toContainText("Experience");
    await shot(1920);
    await nav.getByRole("button", { name: "Done" }).click();
    await page.setViewportSize({ width: 375, height: 667 });
    await expect(field(page, "Section")).toBeVisible();
    await page.getByRole("button", { name: "Reorder sections" }).click();
    const dialog = page.getByRole("dialog", { name: "Reorder sections" });
    await dialog.getByRole("button", { name: "Move Summary up" }).click();
    await expect(dialog.getByRole("listitem").nth(1)).toContainText("Summary");
    await shot(375);
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(dialog).toBeHidden();
    await waitForSaved(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await expect(first).toContainText("Projects");
    await expect(nav.getByRole("link").nth(2)).toContainText("Summary");
    const pdf = await downloadPdfFromEditor(page);
    const { text } = await downloadedPdfText(pdf, test.info().outputPath("reordered.pdf"));
    expect(text).toMatch(/CampusConnect.*Final-year student who builds/);
  });

  test("a failed save shows Not saved with Retry until it saves; Retry saves the latest edits once", async ({ page }) => {
    await newResume(page);
    const resumePath = new URL(page.url()).pathname;
    expectOfflineRequests(resumePath);
    const status = page.getByRole("status").filter({ hasText: "Not saved" }).locator("visible=true");
    // A save is a Server Action POST to the editor's URL; count the ones carrying our edits.
    let offline = true;
    let cutOff = 0;
    const saves: string[] = [];
    await page.route(`**${resumePath}*`, async (route) => {
      const request = route.request();
      if (request.method() !== "POST" || !request.headers()["next-action"]) return route.continue();
      if (offline) {
        cutOff += 1;
        return route.abort("internetdisconnected");
      }
      if (request.postData()?.includes("Ananya Iyer")) saves.push(request.postData()!);
      return route.continue();
    });

    await test.step("the connection drops while typing: Not saved, the reason and Retry", async () => {
      await field(page, "Full name").fill("Ananya Iyer");
      await expect(status).toBeVisible({ timeout: 20_000 });
      await expect(status).toContainText("Check your connection");
      await expect(status.getByRole("button", { name: "Retry" })).toBeVisible();
    });

    await test.step("typing on keeps Not saved in sight (the edit is kept, not saved)", async () => {
      // A real click: Chrome shows the leave warning only after a user gesture.
      await field(page, "Headline").click();
      await field(page, "Headline").fill("Final-year CSE student");
      await expect(status).toBeVisible();
      await expect(page.getByText("Unsaved changes")).toHaveCount(0);
      // Its own save fails too, and Retry comes back.
      await expect.poll(() => cutOff, { timeout: 20_000 }).toBe(2);
      await expect(status.getByRole("button", { name: "Retry" })).toBeEnabled({ timeout: 20_000 });
    });

    await test.step("leaving now (nothing pending, the last save failed) asks first", async () => {
      const dialog = page.waitForEvent("dialog");
      // Reload from a timer, so the evaluate returns before the dialog blocks the page.
      await page.evaluate(() => {
        setTimeout(() => window.location.reload(), 0);
      });
      const leave = await dialog;
      expect(leave.type()).toBe("beforeunload");
      await leave.dismiss(); // stay on the page
      await expect(status).toBeVisible();
      await expect(field(page, "Headline")).toHaveValue("Final-year CSE student");
    });

    await test.step("back online: Retry from the keyboard saves the latest content once", async () => {
      offline = false;
      const retry = status.getByRole("button", { name: "Retry" });
      await retry.focus();
      await page.keyboard.press("Enter");
      await waitForSaved(page);
      await expect(status).toHaveCount(0);
      await page.waitForTimeout(2_500); // longer than the autosave debounce: no second save follows
      expect(saves).toHaveLength(1);
      expect(saves[0]).toContain("Final-year CSE student");
    });

    await test.step("a reload shows what was saved", async () => {
      await page.unroute(`**${resumePath}*`);
      await page.reload();
      await expect(field(page, "Full name")).toHaveValue("Ananya Iyer");
      await expect(field(page, "Headline")).toHaveValue("Final-year CSE student");
    });
  });

  test("no Chat destination at 375, 768 and 1280; old ?view=chat and ?mode=chat links open Edit", async ({ page }) => {
    await newResume(page);
    const resumeUrl = new URL(page.url());
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : width === 768 ? 1024 : 800 });
      // The phone's bottom tabs at 375, the rail from 768.
      await expect(page.getByRole("tab", { name: "Analysis", exact: true }).locator("visible=true")).toBeVisible();
      await expect(page.getByRole("tab", { name: "Chat" })).toHaveCount(0);
      await expect(page.getByText("Chat is coming soon")).toHaveCount(0);
    }
    for (const query of ["?view=chat", "?mode=chat"]) {
      await page.goto(resumeUrl.pathname + query);
      await expect(page.getByRole("heading", { level: 2, name: "Basics" })).toBeVisible();
      await expect(page.getByRole("tab", { name: "Edit", exact: true }).locator("visible=true")).toHaveAttribute("aria-selected", "true");
      await expect.poll(() => new URL(page.url()).search).toBe("");
    }
  });

  test("phones: bottom tabs switch modes, Preview is a tab, 44px targets, no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await test.step("open a new resume", async () => newResume(page));

    const tabs = page.getByRole("tablist", { name: "Workspace" });
    const noSidewaysScroll = async () =>
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

    await test.step("four tabs (no Chat), each at least 44px", async () => {
      await expect(tabs).toBeVisible();
      const names = await tabs.getByRole("tab").allTextContents();
      expect(names).toEqual(["Analysis", "Tailoring", "Edit", "Preview"]);
      for (const box of await Promise.all((await tabs.getByRole("tab").all()).map((t) => t.boundingBox()))) {
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.width).toBeGreaterThanOrEqual(44);
      }
      await expect(page.getByRole("tablist", { name: "Workspace mode" })).toBeHidden(); // the desktop rail
      await noSidewaysScroll();
    });

    await test.step("Analysis shows the score and no unavailable actions; Tailoring waits for content", async () => {
      await openMode(page, "Analysis");
      await expect(page.getByRole("heading", { name: "ATS score" })).toBeVisible();
      await expect(page.getByText(/Coming with Chat/)).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Try another template" })).toBeVisible();
      await noSidewaysScroll();
      await openMode(page, "Tailoring");
      // A new, empty resume has nothing to tailor yet.
      await expect(page.getByRole("heading", { name: "Nothing to tailor yet" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Open Edit" }).locator("visible=true")).toBeVisible();
      await noSidewaysScroll();
    });

    await test.step("Preview is its own tab; Edit brings the form back", async () => {
      await openMode(page, "Preview");
      await expect(page.getByRole("region", { name: "Resume preview" })).toBeVisible();
      await expect(page.locator("#editor-section-heading")).toBeHidden();
      await noSidewaysScroll();
      await openMode(page, "Edit");
      await expect(page.getByRole("heading", { level: 2, name: "Basics" })).toBeVisible();
      await expect(page.getByRole("region", { name: "Resume preview" })).toBeHidden();
    });

    await test.step("arrow keys move between tabs", async () => {
      await tabs.getByRole("tab", { name: "Edit" }).focus();
      await page.keyboard.press("ArrowRight");
      await expect(tabs.getByRole("tab", { name: "Preview" })).toBeFocused();
      await expect(tabs.getByRole("tab", { name: "Preview" })).toHaveAttribute("aria-selected", "true");
    });

    await test.step("Report a bug is in the More menu (no side tab on phones); Cancel sends nothing", async () => {
      await expect(page.getByRole("button", { name: "Report a bug" })).toBeHidden();
      await chooseMenuItem(page.getByRole("button", { name: "More actions" }), "Report a bug");
      const dialog = page.getByRole("dialog", { name: "Report a bug" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toBeHidden();
      await noSidewaysScroll();
    });
  });
});
