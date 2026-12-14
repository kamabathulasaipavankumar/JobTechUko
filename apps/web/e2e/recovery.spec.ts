import { expect, test } from "./fixtures";

test("recovery validates email and handles a missing link without sending mail", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email").fill("invalid");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByText("Enter a valid email address")).toBeVisible();
  await page.goto("/reset-password");
  await expect(page.getByRole("alert")).toContainText("expired");
  await page.getByRole("link", { name: "Request a new link" }).click();
  await expect(page.getByRole("heading", { name: "Forgot password?" })).toBeVisible();
});

test("reset validates passwords before attempting verification", async ({ page }) => {
  await page.goto("/reset-password#token_hash=synthetic");
  await page.getByLabel("New password", { exact: true }).fill("synthetic-password");
  await page.getByLabel("Confirm password", { exact: true }).fill("different");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByRole("alert")).toContainText("Passwords do not match");
  expect(new URL(page.url()).hash).toBe("");
});
