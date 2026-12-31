import { test as base, expect, type Browser, type Download, type Locator, type Page } from "@playwright/test";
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

/** "422 /api/import": a 4xx reply a test triggers on purpose (Chrome logs every 4xx as a console error). */
const expectedClientErrors = new Set<string>();

/**
 * Declare one deliberate 4xx reply (exact status and path), e.g. the import API
 * refusing a scanned PDF with 422. Only that status for that path is ignored;
 * every other console error, crash or 5xx still fails the test.
 */
export function expectClientError(status: number, path: string) {
  if (status < 400 || status > 499) throw new Error("expectClientError is for 4xx replies only");
  expectedClientErrors.add(`${status} ${path}`);
}

/** Paths whose requests a test cuts off on purpose (see expectOfflineRequests). */
const expectedOffline = new Set<string>();

/**
 * Declare that a test aborts requests to this path with `internetdisconnected`
 * (a simulated lost connection): Chrome's "Failed to load resource:
 * net::ERR_INTERNET_DISCONNECTED" for that path only is ignored. Any other
 * console error, crash or 5xx still fails the test.
 */
export function expectOfflineRequests(path: string) {
  expectedOffline.add(path);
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
      // A deliberate 4xx from an API (see expectClientError).
      const status = /status of (4\d\d)\b/.exec(msg.text())?.[1];
      if (status && url && expectedClientErrors.has(`${status} ${new URL(url).pathname}`)) return;
      // A deliberately cut-off request (see expectOfflineRequests).
      if (url && msg.text().includes("net::ERR_INTERNET_DISCONNECTED") && expectedOffline.has(new URL(url).pathname)) return;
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

/**
 * The page is on `path` with exactly these query params, in any order (a
 * param set to null must be absent; others may be present). Never compare
 * whole URL strings: param order and params of other modes aren't the test.
 */
/** One query param of the current URL, for `expect.poll(urlParam(page, "view")).toBe("design")`. */
export function urlParam(page: Page, name: string) {
  return () => new URL(page.url()).searchParams.get(name);
}

export async function expectUrl(page: Page, path: string, params: Record<string, string | null> = {}) {
  await expect
    .poll(() => {
      const url = new URL(page.url());
      return { path: url.pathname, ...Object.fromEntries(Object.keys(params).map((k) => [k, url.searchParams.get(k)])) };
    }, { timeout: 15_000 })
    .toEqual({ path, ...params });
}

export async function login(page: Page, account = credentials) {
  await page.goto("/login");
  // Fill and submit once React has hydrated the form (data-hydrated), so the
  // client-side submit path (pending state, inline errors) is the one tested.
  await expect(page.locator('form[data-hydrated="true"]')).toBeAttached();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Log in" }).click();
  // The form's own error ("Too many attempts…", "Wrong email or password") or an error toast.
  await navigateOrFail(page, "**/dashboard**", page.locator("form").getByRole("alert").or(errorToast(page)), "Log in");
}

/** An error toast (sonner). */
export function errorToast(page: Page) {
  return page.locator('[data-sonner-toast][data-type="error"]');
}

/**
 * Waits for a navigation, but fails at once with the page's visible error text
 * when `errors` shows up first (a rate limit, a failed Server Action), instead
 * of waiting out the test timeout. Also fails after `timeout` with the URL the
 * page is still on.
 */
export async function navigateOrFail(page: Page, url: string | RegExp, errors: Locator, what: string, timeout = 45_000) {
  const error = errors.first();
  const outcome = await Promise.race([
    page.waitForURL(url, { timeout }).then(() => "navigated" as const),
    error.waitFor({ state: "visible", timeout }).then(() => "error" as const),
  ]).catch(() => "timeout" as const);
  if (outcome === "error") {
    const text = (await error.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
    throw new Error(`${what} failed: the page shows "${text}" (still on ${page.url()})`);
  }
  if (outcome === "timeout") throw new Error(`${what}: no navigation to ${String(url)} within ${timeout / 1000}s (still on ${page.url()})`);
}

/**
 * Accounts without the current consent see the privacy prompt first; then the
 * first dashboard visit in a fresh browser shows the onboarding modal. Accept
 * the one and skip the other. The server gate precedes the dashboard. Never
 * decide from what is visible: wait for the markers that say each is decided
 * (`data-consent` from ConsentGate, `data-onboarding` from the dashboard's
 * tour once hydrated). Otherwise a modal opens after we looked and blocks the
 * next click.
 */
export async function skipTourIfShown(page: Page) {
  const consent = page.locator("[data-consent]");
  await consent.waitFor({ state: "attached", timeout: 30_000 });
  if ((await consent.getAttribute("data-consent")) === "needed") {
    await page.getByRole("button", { name: "I agree" }).click();
    await expect(page.getByRole("alertdialog", { name: "Your privacy, in short" })).toBeHidden();
    // The page refreshes after consent; the gate then says so.
    await expect(page.locator('[data-consent="given"]')).toBeAttached({ timeout: 15_000 });
  }
  if (!new URL(page.url()).pathname.startsWith("/dashboard")) return;
  const tour = page.locator("[data-onboarding]");
  await tour.waitFor({ state: "attached", timeout: 30_000 });
  if ((await tour.getAttribute("data-onboarding")) === "open") {
    await page.getByRole("button", { name: "Skip tour" }).click();
    await expect(page.getByRole("dialog", { name: "Welcome to JobTechUko" })).toBeHidden();
    await expect(page.locator('[data-onboarding="done"]')).toBeAttached();
  }
}

/**
 * Create an empty resume from the dashboard and wait for the editor. With no
 * resumes the empty state offers two starts (First resume · I have work
 * experience); otherwise "New resume" is a menu with the same two starts, then
 * Import and Duplicate. `start` picks one; the default is the first resume.
 */
export async function newResume(page: Page, start: "first" | "experienced" = "first") {
  const trigger = page.locator('[data-tour="new-resume"]').first();
  await expect(trigger).toBeVisible();
  if ((await trigger.getAttribute("aria-haspopup")) === "menu") {
    // Disabled until hydrated (useHydrated); click() waits for it to be enabled.
    await trigger.click();
    const item = start === "first" ? "First resume (student or fresher)" : "I have work experience";
    await (await expandedMenu(trigger)).getByRole("menuitem", { name: item }).click();
  } else {
    // By its start, not its copy (dashboard.spec checks the names and descriptions).
    await trigger.locator(`button[data-start="${start}"]`).click();
  }
  // createResume reports a failure (e.g. the resume limit) as an error toast.
  await navigateOrFail(page, /\/resume\/[0-9a-f-]{36}/, errorToast(page), "New resume");
}

/** Base UI portals menus outside their triggers. Follow the specific trigger
 * even if another menu with identical action labels is still exiting. */
async function expandedMenu(trigger: Locator) {
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(trigger).toHaveAttribute("aria-controls", /\S+/);
  const id = await trigger.getAttribute("aria-controls");
  if (!id) throw new Error("Expanded menu lost its aria-controls target");
  const page = trigger.page();
  const menu = page.getByRole("menu").and(page.locator(`[id=${JSON.stringify(id)}]`));
  await expect(menu).toBeVisible();
  return menu;
}

async function openMenu(trigger: Locator) {
  await trigger.click();
  return expandedMenu(trigger);
}

export async function chooseMenuItem(trigger: Locator, name: string | RegExp) {
  const menu = await openMenu(trigger);
  await menu.getByRole("menuitem", { name }).click();
}

/** The dashboard's ⋯ menu of one resume (exact title: "Resume" never matches "Resume (2)"). */
export function cardMenu(page: Page, title: string | RegExp) {
  return typeof title === "string"
    ? page.getByRole("button", { name: `More actions for ${title}`, exact: true })
    : page.getByRole("button", { name: title });
}

/**
 * One resume's card on the dashboard (grid view), found by its exact title.
 * Other links on the page name the title too ("Edit …", "Improve …", the
 * getting-started links), so never look the title up page-wide.
 */
export function resumeCard(page: Page, title: string) {
  return page.getByRole("article").filter({ has: page.getByRole("link", { name: title, exact: true }) });
}

/** Wait for autosave to finish ("Saved" in the editor's status). */
export async function waitForSaved(page: Page) {
  // Tailoring stays mounted in Edit mode. Its hidden email status also says "Saved".
  await expect(page.getByRole("status").getByText("Saved", { exact: true })).toBeVisible({ timeout: 20_000 });
}

/** A visible field by its label (all section forms stay mounted, hidden ones too). */
export function field(page: Page, label: string) {
  return page.getByLabel(label, { exact: true }).locator("visible=true");
}

/**
 * Choose a template (radios are visually hidden; users click the label). In the
 * editor the picker is in design mode ("Templates & settings"): opened first, closed after with Done.
 */
export async function chooseTemplate(page: Page, label: string) {
  const radio = page.getByRole("radio", { name: label, exact: true }).locator("visible=true");
  const inEditor = (await radio.count()) === 0;
  if (inEditor) await openTemplates(page);
  await page.locator("label").filter({ has: radio }).click();
  await expect(radio).toBeChecked();
  if (inEditor) await closeTemplates(page);
}

/** The editor's design mode panel ("Templates & settings": a region beside the preview, not a dialog). */
export function designPanel(page: Page) {
  return page.getByRole("region", { name: "Templates & settings" });
}

/** Opens design mode (top bar on desktop, the More menu on phones). */
export async function openTemplates(page: Page) {
  const button = page.getByRole("button", { name: /^Templates(?: & settings)?$/ });
  const more = page.getByRole("button", { name: "More actions", exact: true });
  // The editor route can resolve before its toolbar mounts.
  await expect(button.or(more).filter({ visible: true })).toBeVisible();
  if (await button.isVisible()) await button.click();
  else await chooseMenuItem(more, "Templates & settings");
  await expect(designPanel(page)).toBeVisible();
}

/** Leaves design mode with its Done button. */
export async function closeTemplates(page: Page) {
  await designPanel(page).getByRole("button", { name: "Done" }).click();
  await expect(designPanel(page)).toBeHidden();
}

/** Switches the workspace mode: the rail on desktop, the bottom tabs on phones. */
export async function openMode(page: Page, name: "Analysis" | "Tailoring" | "Edit" | "Preview") {
  const tab = page.getByRole("tab", { name, exact: true }).locator("visible=true");
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

/**
 * Opens an Edit section (and the Edit mode if needed): the section select
 * on narrow panels, the section list on wide panels. `name` is the start of the label.
 */
export async function openSection(page: Page, name: string) {
  const heading = page.locator("#editor-section-heading");
  if (!(await heading.isVisible())) await openMode(page, "Edit");
  const nav = page.getByRole("navigation", { name: "Resume sections" });
  if (await nav.isVisible()) {
    await nav.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  } else {
    // Option labels carry a live status ("Basics ✓", "Education (1)"), so pick the
    // option's stable value (the section key) and retry if a re-render (autosave,
    // validity) swallowed the change.
    const select = field(page, "Section");
    await expect(async () => {
      const options = await select.locator("option").evaluateAll((els) =>
        els.map((el) => ({ value: (el as HTMLOptionElement).value, text: el.textContent ?? "" })),
      );
      const option = options.find((o) => o.text.startsWith(name));
      if (!option) throw new Error(`No section starting with "${name}"`);
      await select.selectOption(option.value);
      await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 15_000 });
  }
  await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
}

/**
 * "Get AI feedback" (or "Re-analyze") in the Analysis mode, through the
 * streaming route with the fake provider: waits for the analyzing dialog to
 * close. The workspace tour opens after a user's first analysis in a browser
 * (each test has a fresh one): `tour: "skip"` (default) skips it, "keep"
 * leaves it open for the tour test.
 */
export async function runAnalysis(page: Page, { tour = "skip" }: { tour?: "skip" | "keep" } = {}) {
  await openMode(page, "Analysis");
  const start = page.getByRole("button", { name: "Get AI feedback" }).or(page.getByRole("button", { name: "Re-analyze" }));
  await start.first().click();
  const dialog = page.getByRole("dialog", { name: "Getting AI feedback" });
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(page.getByText("AI overview")).toBeVisible();
  if (tour === "keep") return;
  await skipWorkspaceTourIfShown(page);
}

/** The first analysis can open a modal tour after the overview renders. */
export async function skipWorkspaceTourIfShown(page: Page) {
  const step = page.getByText(/^Step 1 of \d+$/);
  if (await step.waitFor({ timeout: 3_000 }).then(() => true, () => false)) {
    await page.keyboard.press("Escape");
    await expect(step).toBeHidden();
  }
}

/** Downloads the PDF from the editor's Download menu. */
export async function downloadPdfFromEditor(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await chooseMenuItem(page.getByRole("button", { name: "Download", exact: true }), "PDF");
    })(),
  ]);
  return download;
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

/**
 * The account is dedicated to E2E: remove every resume it owns (afterAll hooks).
 * A dashboard delete only hides the card for the 6 s Undo window; the server
 * delete runs when it ends (closing the page sooner would keep the resume), so
 * hide them all, wait out the window, then reload and repeat until none are left.
 */
export async function deleteAllResumes(browser: Browser) {
  if (!hasCredentials) return;
  const page = await browser.newPage({ baseURL: "http://localhost:3100" }); // hooks at worker scope have no baseURL fixture
  await login(page);
  await skipTourIfShown(page);
  for (let round = 0; round < 6; round++) {
    let deleted = 0;
    for (let i = 0; i < 60; i++) {
      const menu = cardMenu(page, /^More actions for /).first();
      // isVisible() doesn't wait: wait (briefly) for a card to stream in.
      if (!(await menu.waitFor({ timeout: 5_000 }).then(() => true, () => false))) break;
      await chooseMenuItem(menu, "Delete");
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await expect(page.getByRole("alertdialog")).toBeHidden();
      deleted += 1;
    }
    if (deleted === 0) break;
    await page.waitForTimeout(UNDO_WINDOW_MS + 1_500);
    await page.reload();
  }
  await page.close();
}

/** The dashboard's Undo window for deletes (`UNDO_MS` in pending-deletes.tsx). */
export const UNDO_WINDOW_MS = 6_000;

/** "Imports n/m this month" from the header's usage menu (reload first: the header is server-rendered). */
export async function importsUsed(page: Page): Promise<number> {
  const trigger = page.getByRole("button", { name: /^AI · \d+ left$/ });
  await trigger.click();
  const row = page.getByRole("dialog", { name: / plan$/ }).getByRole("listitem").filter({ hasText: "Imports" });
  const text = (await row.textContent()) ?? "";
  await page.keyboard.press("Escape");
  const match = /(\d+)\/\d+ this month/.exec(text);
  if (!match) throw new Error(`Couldn't read the import count from: ${text}`);
  return Number(match[1]);
}

/** A fictional student's resume for tailoring (fake provider): one project, skills, a headline and a summary. */
export const TAILOR_RESUME = Object.freeze({
  name: "Asha Verma",
  headline: "Final-year B.Tech CSE student",
  summary: "Final-year student who builds web apps with JavaScript",
  skills: ["Python", "SQL", "JavaScript", "ReactJS", "HTML", "CSS", "Git"],
  project: "CampusConnect",
  // REST APIs (a JD must-have) only in a bullet: partial credit, so the fake summary proposal
  // that names it raises the match honestly.
  bullets: ["Designed the database schema in SQL and wrote REST APIs for 300 campus events", "Built the event pages in ReactJS and JavaScript"],
});

/** A fictional fresher JD: React, TypeScript and Redux asked for; Next.js and Jest nice to have. */
export const TAILOR_JD = [
  "Frontend Developer (Fresher)",
  "We are looking for a Frontend Developer to join our product team in Bengaluru.",
  "Responsibilities:",
  "- Build responsive pages in React and TypeScript",
  "- Work with designers to turn screens into reusable components",
  "- Connect the UI to REST APIs and fix bugs reported by users",
  "Requirements:",
  "- Good knowledge of JavaScript, React, TypeScript, HTML and CSS",
  "- Familiar with Git and Redux",
  "- Good communication and teamwork",
  "Nice to have:",
  "- Next.js, Jest",
].join("\n");

/** Creates TAILOR_RESUME through the editor and waits until it's saved. Returns its id. */
export async function seedTailorResume(page: Page): Promise<string> {
  await newResume(page);
  const id = /\/resume\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  await field(page, "Full name").fill(TAILOR_RESUME.name);
  await field(page, "Headline").fill(TAILOR_RESUME.headline);
  await openSection(page, "Summary");
  await field(page, "Professional summary").fill(TAILOR_RESUME.summary);
  await openSection(page, "Skills");
  await page.getByRole("button", { name: "Add skill group" }).click();
  await field(page, "Category").fill("Technical");
  for (const [i, skill] of TAILOR_RESUME.skills.entries()) {
    await field(page, `Skill ${i + 1}`).fill(skill);
    if (i < TAILOR_RESUME.skills.length - 1) await field(page, `Skill ${i + 1}`).press("Enter");
  }
  await field(page, `Skill ${TAILOR_RESUME.skills.length}`).blur();
  await openSection(page, "Projects");
  await page.getByRole("button", { name: "Add project" }).click();
  await field(page, "Project name").fill(TAILOR_RESUME.project);
  await page.getByRole("button", { name: "Add bullet" }).click();
  await field(page, "Bullet 1").fill(TAILOR_RESUME.bullets[0]!);
  await field(page, "Bullet 1").press("Enter");
  await field(page, "Bullet 2").fill(TAILOR_RESUME.bullets[1]!);
  await field(page, "Bullet 2").blur();
  await waitForSaved(page);
  return id;
}

/**
 * From the dashboard: imports a synthetic PDF (fake AI), fills the role the
 * fake parser leaves empty (when there is one), and stops on the review screen ("Create resume"
 * enabled). `bytes` from test/fixtures/import (e.g. `layoutPdf("campus")`).
 */
export async function importPdfToReview(page: Page, bytes: Uint8Array) {
  await page.getByRole("link", { name: /^Import resume$|import a PDF or DOCX/i }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Import your resume" })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: "resume.pdf", mimeType: "application/pdf", buffer: Buffer.from(bytes) });
  await page.getByRole("button", { name: "Read my resume" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Check your imported resume" })).toBeVisible({ timeout: 60_000 });
  // A job the file gives no type for is left unset (never a guessed internship): pick one.
  for (const type of await field(page, "Type of work").all()) {
    if ((await type.inputValue()) === "") await type.selectOption("Full-time");
  }
  const role = field(page, "Role");
  if ((await role.count()) > 0 && (await role.first().getAttribute("aria-invalid")) === "true") {
    await role.first().fill("Software Engineer Intern");
    await role.first().blur();
  }
  await expect(page.getByRole("button", { name: "Create resume" })).toBeEnabled();
}
