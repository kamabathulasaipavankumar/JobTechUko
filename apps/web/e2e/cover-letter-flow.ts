import type { Page } from "@playwright/test";
import { expect, field, seedTailorResume, TAILOR_JD } from "./fixtures";

export async function saveCopyForLetter(page: Page) {
  const baseId = await seedTailorResume(page);

  // A tailored copy: match, tailor, accept one change, save.
  await page.goto(`/resume/${baseId}?view=tailoring`);
  await field(page, "Job description").fill(TAILOR_JD);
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
  await expect(page.getByRole("region", { name: "Cover letter" })).toBeVisible();
  return new URL(page.url()).pathname.split("/").at(-1)!;
}
