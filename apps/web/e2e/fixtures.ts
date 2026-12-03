import { test as base, expect, type Download, type Page } from "@playwright/test";
import { extractText } from "unpdf";

/**
 * Every test fails if the page logs a console error, throws an uncaught
 * exception (page crash) or gets a 5xx from our own server. This catches
 * runtime bugs that typecheck/build can't (e.g. calling a client function
 * from the server, hydration mismatches).
 */
type Problems = { list: string[] };

/** Paths a test visits on purpose to check the 404 page; their load error is expected. */
const expectedNotFound = new Set<string>();

/** Visit a path that should 404, without the fixture treating it as a runtime error. */
export async function expectNotFound(page: Page, path: string) {
  expectedNotFound.add(path);
  const response = await page.goto(path);
  expect(response?.status()).toBe(404);
}

/**
 * A signed-in page that calls notFound() inside <Suspense>: Next has already
 * started streaming, so the status stays 200 (with noindex), but the not-found
 * UI replaces the content. Check the UI and that the real content never shows.
 */
export async function expectStreamedNotFound(page: Page, path: string, hiddenHeading: string) {
  await page.goto(path);
  await expect(page.getByText("We couldn't find that page")).toBeVisible();
  await expect(page.getByRole("heading", { name: hiddenHeading })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
}

export const test = base.extend<{ problems: Problems }>({
  // `auto: true`: runs for every test without needing to be requested.
  problems: [
    async ({ page, baseURL }, use, testInfo) => {
    const problems: Problems = { list: [] };
    const ownOrigin = baseURL ? new URL(baseURL).origin : "";

    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const url = msg.location().url;
      // A deliberately visited 404 page (see expectNotFound) logs its own document load.
      if (url && expectedNotFound.has(new URL(url).pathname)) return;
      problems.list.push(`console.error: ${msg.text()}${url ? ` (${url})` : ""}`);
    });
    page.on("pageerror", (error) => problems.list.push(`page crash: ${error.message}`));
    page.on("response", (response) => {
      if (response.status() >= 500 && response.url().startsWith(ownOrigin)) {
        problems.list.push(`HTTP ${response.status()}: ${response.url()}`);
      }
    });

    await use(problems);

    if (problems.list.length > 0) {
      await testInfo.attach("runtime-errors", { body: problems.list.join("\n"), contentType: "text/plain" });
    }
    expect(problems.list, "page logged errors or crashed (see runtime-errors attachment)").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const credentials = {
  email: process.env.E2E_EMAIL ?? "",
  password: process.env.E2E_PASSWORD ?? "",
};
export const hasCredentials = Boolean(credentials.email && credentials.password);

export async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(credentials.email);
  await page.getByLabel("Password", { exact: true }).fill(credentials.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL("**/dashboard**");
}

/**
 * Accounts without the current consent see the privacy prompt first; then the
 * first dashboard visit in a fresh browser shows the onboarding modal. Accept
 * the one and skip the other. Both stream in, so wait for EITHER a modal or the
 * page heading (an open modal hides the heading from the accessibility tree).
 */
export async function skipTourIfShown(page: Page) {
  const agree = page.getByRole("button", { name: "I agree" });
  const skip = page.getByRole("button", { name: "Skip tour" });
  const heading = page.getByRole("heading", { level: 1 });
  await agree.or(skip).or(heading).first().waitFor({ timeout: 30_000 });
  if (await agree.isVisible()) {
    await agree.click();
    await expect(page.getByRole("alertdialog", { name: "Your privacy, in short" })).toBeHidden();
    // The page refreshes after consent; on the dashboard the tour then opens.
    await skip.waitFor({ timeout: 15_000 }).catch(() => {});
  }
  if (await skip.isVisible()) {
    await skip.click();
    await expect(page.getByRole("dialog", { name: "Welcome to Resumora" })).toBeHidden();
  }
}

/** Wait for autosave to finish ("Saved" in the editor's status). */
export async function waitForSaved(page: Page) {
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 20_000 });
}

/** A visible field by its label (all section forms stay mounted, hidden ones too). */
export function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true }).locator("visible=true");
}

/** Choose a template in the editor's picker (radios are visually hidden; users click the label). */
export async function chooseTemplate(page: Page, label: string) {
  const radio = page.getByRole("radio", { name: label, exact: true }).locator("visible=true");
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
}

/** The editor's main preview page (not the picker thumbnails). */
export function previewPage(page: Page) {
  return page.locator("[data-preview-page] article[data-template]").locator("visible=true");
}

/** Text of a downloaded PDF, whitespace collapsed (what an ATS would read). */
export async function downloadedPdfText(download: Download, savePath: string) {
  await download.saveAs(savePath);
  const { readFile } = await import("node:fs/promises");
  const { text, totalPages } = await extractText(new Uint8Array(await readFile(savePath)), { mergePages: true });
  return { text: text.replace(/\s+/g, " "), totalPages };
}
