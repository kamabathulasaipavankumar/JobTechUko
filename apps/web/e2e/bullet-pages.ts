import type { Page } from "@playwright/test";
import { chooseTemplate, expect, field, login, newResume, openSection, previewPage, skipTourIfShown, waitForSaved } from "./fixtures";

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

export async function seedLongResume(page: Page) {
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
    await field(page, "Type of work").last().selectOption("Internship");
    await field(page, "Role").last().fill(`Software Engineering Intern ${i}`);
    await field(page, "Organization").last().fill(`Example Technologies ${i} Pvt. Ltd.`);
    await page.getByRole("button", { name: "Add bullet" }).locator("visible=true").last().click();
    await pasteLines(page, bullets(i));
  }
  await page.keyboard.press("Tab");
  await waitForSaved(page);
}

export async function crossPage(page: Page, capture?: () => Promise<unknown>) {
  const pages = previewPage(page);
  await expect(pages).toHaveCount(2);
  await openSection(page, "Basics");
  await page.getByRole("switch", { name: "Edit on the page" }).click();
  const last = pages.first().locator('[data-find*=":bullets:"]').last();
  const key = await last.getAttribute("data-find");
  const selector = '[data-find="' + key + '"]';
  await last.click();
  const input = page.locator("[data-inline-input]");
  await input.press("End");
  await input.press("Enter");
  await expect(page.getByRole("alert").filter({hasText:"Maximum 8 bullets"})).toBeVisible();
  const handle = await input.elementHandle();
  const zoom = await pages.first().evaluate(el => el.getBoundingClientRect().width);
  // Locate the first wrap that moves this bullet. Font metrics can vary by machine.
  let low = 1, high = 300;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    await input.fill("W".repeat(mid));
    if (await pages.last().locator(selector).count()) high = mid;
    else low = mid;
  }
  await input.fill("W".repeat(low));
  await input.press("End");
  for (const [key, side, caret] of [["W",1,high],["Backspace",0,low]] as const) {
    await input.press(key);
    await expect(pages.nth(side).locator(selector)).toHaveText("W".repeat(caret));
    await expect(input).toBeFocused();
    expect(await input.evaluate((el,original) => el === original, handle)).toBe(true);
    expect(await input.evaluate((el:HTMLTextAreaElement) => [el.selectionStart,el.selectionEnd])).toEqual([caret,caret]);
    expect(await pages.first().evaluate(el => el.getBoundingClientRect().width)).toBe(zoom);
    if (side) await capture?.();
  }
  await input.press("Escape");
}
