import { downloadedPdfText, openMode, openSection, waitForSaved, TAILOR_JD, TAILOR_RESUME, deleteAllResumes, expect, field, hasCredentials, login, seedTailorResume, skipTourIfShown, test } from "./fixtures";

const JD = `${TAILOR_JD}\nTo apply, send your resume to careers [at] example-tech [dot] example.\nJob Code: REQ-2041\nSubject: Frontend Developer - <your name>`;

test.describe("application email on a tailored copy", () => {
  test.skip(!hasCredentials || !process.env.CI, "Requires the local CI stack with fake AI");
  test.afterAll(async ({ browser }) => deleteAllResumes(browser));

  test("save, replace, export, delete and race two AI requests", async ({ page }) => {
    await login(page);
    await skipTourIfShown(page);
    const baseId = await seedTailorResume(page);

    await openSection(page, "Basics");
    await field(page, "Phone").fill("9876543210");
    await field(page, "Phone").blur();
    await waitForSaved(page);
    // A tailored copy: match, tailor, accept one change, save.
    await page.goto(`/resume/${baseId}?view=tailoring`);
    await field(page, "Job description").fill(JD);
    await field(page, "Job title (optional)").fill("Frontend Developer");
    await field(page, "Company (optional)").fill("Example Tech");
    await page.getByRole("button", { name: "Check my match" }).click();
    await page.getByRole("button", { name: "Tailor my resume" }).click({ timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 2, name: "Suggested changes" })).toBeVisible({ timeout: 30_000 });
    await page.getByRole("group", { name: "Suggested change: Summary" }).getByRole("button", { name: /^Accept: / }).click();
    await page.getByRole("button", { name: "Save as new resume" }).click();
    await page.getByRole("button", { name: "Save tailored resume" }).click();
    await page.waitForURL((url) => /\/resume\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.includes(baseId), { timeout: 30_000 });
    await page.getByRole("button", { name: "Next: draft an application email" }).click();
    const card = page.locator("#application-drafts");
    await expect(card.getByRole("heading", { name: "Application email" })).toBeFocused();
    const job = page.locator("#copy-match-heading");
    await expect(job).toContainText("Tailored for");
    const title = await job.innerText();
    const ats = page.getByRole("button", { name: /^ATS score/ });
    await expect(ats).toBeVisible();
    const score = await ats.getAttribute("aria-label");
    const recipient = card.getByLabel("To (optional)");
    await expect(recipient).toHaveValue("careers@example-tech.example");
    await card.getByRole("button", { name: "Use free template" }).click();
    const message = card.getByLabel("Message", { exact: true });
    const phone = card.getByRole("checkbox");
    await expect(phone).toBeChecked();
    const subject = card.getByLabel("Subject", { exact: true });
    await expect(subject).toHaveValue(`Frontend Developer - ${TAILOR_RESUME.name} - REQ-2041`);
    const gmail = card.getByRole("link", { name: /^Gmail/ });
    const mail = card.getByRole("link", { name: "Mail app" });
    await expect(gmail).toHaveAttribute("href", /^https:\/\/mail\.google\.com\/mail\/\?/);
    await expect(mail).toHaveAttribute("href", /^mailto:careers@example-tech\.example\?/);
    const gmailUrl = new URL((await gmail.getAttribute("href"))!);
    const mailUrl = new URL((await mail.getAttribute("href"))!);
    expect(gmailUrl.searchParams.get("to")).toBe(await recipient.inputValue());
    const signature = await card.locator("[data-email-signature]").textContent();
    expect(signature).toContain("I have attached my resume for your review.\n\nRegards,");
    const body = (await message.inputValue()).trimEnd() + "\n\n" + signature;
    for (const url of [gmailUrl, mailUrl]) {
      expect(url.searchParams.get(url === gmailUrl ? "su" : "subject")).toBe(await subject.inputValue());
      expect(url.searchParams.get("body")).toBe(body.replace(/\n/g, "\r\n"));
    }
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(page.url()).origin });
    const checkCopy = async (name: string, expected: string) => {
      await card.getByRole("button", { name, exact: true }).click();
      await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
    };
    await checkCopy("Copy Subject", await subject.inputValue());
    await checkCopy("Copy Message", body);
    await checkCopy("Copy all", `To: ${await recipient.inputValue()}\nSubject: ${await subject.inputValue()}\n\n${body}`);
    await recipient.fill("recruiter@gmail.com");
    await expect(card.getByRole("note").filter({ hasText: "personal email address" })).toBeVisible();
    await message.fill("Long paragraph. ".repeat(120).trim());
    await expect(card.getByRole("button", { name: "Gmail" })).toBeDisabled();
    await expect(card.getByRole("button", { name: "Mail app" })).toBeDisabled();
    await expect(card.getByText("Too long to open directly, use Copy All.")).toBeVisible();
    await checkCopy("Copy Message", (await message.inputValue()) + "\n\n" + signature);
    const marker = "SyntheticEmailOnlyMarker";
    await message.fill(marker);
    await recipient.clear();
    await phone.uncheck();
    await expect(card.getByRole("status")).toHaveText("Saved");
    await page.reload();
    await expect(message).toHaveValue(marker);
    await expect(ats).toHaveAttribute("aria-label", score!);
    const download = page.waitForEvent("download");
    await card.getByRole("button", { name: "Download PDF" }).click();
    const pdf = await downloadedPdfText(await download, test.info().outputPath("tailored.pdf"));
    expect(pdf.text).toContain(TAILOR_RESUME.name);
    expect(pdf.text).not.toContain(marker);

    const more = card.getByRole("button", { name: "More email actions" });
    await more.click();
    await page.getByRole("menuitem", { name: "Use free template" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Keep my draft" }).click();
    await expect(message).toHaveValue(marker);
    await more.click();
    await page.getByRole("menuitem", { name: "Use free template" }).click();
    await page.getByRole("button", { name: "Replace it" }).click();
    await expect(message).not.toHaveValue(marker);
    await page.reload();
    await expect(recipient).toHaveValue("");
    await expect(phone).not.toBeChecked();
    await expect(gmail).toBeVisible();
    await expect(mail).toBeVisible();
    for (const link of [gmail, mail]) {
      expect(decodeURIComponent((await link.getAttribute("href"))!)).not.toMatch(/careers@example|98765/);
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(card).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
    await more.click();
    await page.getByRole("menuitem", { name: "Delete draft" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete draft" }).click();
    await expect(message).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();
    await expect(job).toHaveText(title);
    await expect(card.getByRole("button", { name: "Use free template" })).toBeEnabled();
    const used = async () => {
      await page.getByRole("button", { name: /^AI · \d+ left$/ }).click();
      const row = page.getByRole("dialog", { name: / plan$/ }).getByRole("listitem").filter({ hasText: "AI drafts" });
      const match = /(\d+)\/\d+ this month/.exec((await row.textContent()) ?? "");
      await page.keyboard.press("Escape");
      expect(match).toBeTruthy();
      return Number(match![1]);
    };
    const before = await used();
    const url = new URL(page.url());
    const generate = () => page.request.post(`/api${url.pathname}/application-email`, {
      headers: { Origin: url.origin }, data: { mode: "ai", to: "", includePhone: false },
    });
    const results = await Promise.all([generate(), generate()]);
    expect(results.map(r => r.status()).sort()).toEqual([200, 409]);
    expect(await results.find(r => r.status() === 409)!.json()).toMatchObject({ code: "in_progress" });
    await page.reload();
    await expect(card.locator('[data-email-source="ai"]')).toBeVisible();
    expect(await used()).toBe(before + 1);
    await recipient.fill("chosen@example-tech.example");
    await expect(card.getByRole("status")).toHaveText("Saved");
    await more.click();
    await page.getByRole("menuitem", { name: "Use free template" }).click();
    await page.getByRole("button", { name: "Replace it" }).click();
    await expect(card.locator('[data-email-source="template"]')).toBeVisible();
    await expect(recipient).toHaveValue("chosen@example-tech.example");
    await openSection(page, "Basics");
    const headline = "Frontend developer and designer";
    await field(page, "Headline").fill(headline);
    await field(page, "Headline").blur();
    await waitForSaved(page);
    await openMode(page, "Tailoring");
    await page.reload();
    await expect(card.locator("[data-email-outdated]")).toBeVisible();
    await expect(recipient).toHaveValue("chosen@example-tech.example");
    await openSection(page, "Basics");
    await expect(field(page, "Headline")).toHaveValue(headline);
  });
});
