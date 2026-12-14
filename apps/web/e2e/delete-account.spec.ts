import { credentials, expect, expectUrl, newResume, skipTourIfShown, test } from "./fixtures";

test("delete only the disposable CI account, then confirm logout and failed re-login", async ({ page }) => {
  test.skip(!process.env.CI, "Only the temporary CI stack creates a disposable account.");
  const email = process.env.E2E_DELETE_EMAIL ?? "";
  const password = process.env.E2E_DELETE_PASSWORD ?? "";
  if (!/^delete-[a-f0-9-]{36}@example\.test$/.test(email) || email === credentials.email || !password) {
    throw new Error("Missing disposable CI account");
  }
  async function submitLogin() {
    await expect(page.locator('form[data-hydrated="true"]')).toBeAttached();
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Log in" }).click();
  }
  await page.goto("/login");
  await submitLogin();
  await expectUrl(page, "/dashboard");
  await skipTourIfShown(page);
  await newResume(page);
  await page.goto("/dashboard");
  await skipTourIfShown(page);
  const open = async () => {
    await page.getByRole("button", { name: /Account menu for Disposable Student/ }).click();
    await page.getByRole("menuitem", { name: "Delete account" }).click();
  };
  await open();
  const dialog = page.getByRole("alertdialog", { name: "Delete account?" });
  const submit = dialog.getByRole("button", { name: "Delete account" });
  await expect(dialog).toContainText(email);
  await dialog.getByRole("textbox").fill("Delete my account");
  await expect(submit).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await open();
  await expect(dialog.getByRole("textbox")).toHaveValue("");
  await dialog.getByRole("textbox").fill("delete my account");
  await submit.click();
  await expectUrl(page, "/");
  await expect(page.getByText("Your account has been deleted.")).toBeVisible();
  await page.goto("/dashboard");
  await expectUrl(page, "/login");
  await submitLogin();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});
