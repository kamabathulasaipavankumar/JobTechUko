import { expect, test } from "./fixtures";

test("recovery validates email and handles a missing link without sending mail", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Forgot password?" })).toBeVisible();
  const email = main.getByRole("textbox", { name: "Email", exact: true });
  await main.getByText("Email", { exact: true }).filter({ visible: true }).click();
  await expect(email).toBeFocused();
  await email.fill("invalid");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("expired");
  await page.getByRole("link", { name: "Request a new link" }).click();
  await expect(page.getByRole("heading", { name: "Forgot password?" })).toBeVisible();
});

test("reset validates passwords before attempting verification", async ({ page }) => {
  await page.goto("/reset-password#token_hash=synthetic");
  await page.getByLabel("New password", { exact: true }).fill("synthetic-password");
  await page.getByLabel("Confirm password", { exact: true }).fill("different");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Passwords do not match");
  expect(new URL(page.url()).hash).toBe("");
});

test("generic recovery confirmation and resend cooldown survive reload on the CI stack", async ({ page }) => {
  test.skip(!process.env.CI, "The CI stack handles synthetic recovery requests.");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill("unknown-student@example.test");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText(/If an account uses this email/)).toBeVisible();
  const resend = page.getByRole("button", { name: /Resend in \d+s/ });
  await expect(resend).toBeDisabled();
  await page.reload();
  await expect(resend).toBeDisabled();
  await expect(page.getByRole("button", { name: "Resend reset link" })).toBeEnabled({ timeout: 70_000 });
});
