import { spawn } from "node:child_process";
import { PRODUCT_NAME } from "@jobtechuko/shared";
import { chooseMenuItem, expect, hasCredentials, login, skipTourIfShown, test } from "./fixtures";

const hint = "Signed up with Google? Use Continue with Google on the log in page.";
const label = "Continue with Google";
const stack = process.env.E2E_LOCAL_URL;
const localStack = stack && ["localhost", "127.0.0.1"].includes(new URL(stack).hostname);

test.describe("Google entry point", () => {
  test.skip(!localStack && !process.env.CI, "Uses the disposable local stack only.");

  for (const screen of ["login", "signup"]) {
    test(`${screen} starts once, preserves intent and restores on Back`, async ({ page, baseURL }) => {
      if (!localStack || !stack) throw new Error("Missing local CI setup");
      await page.setViewportSize({ width: 375, height: 667 });
      const path = "/" + screen + "?intent=edit&source=paste";
      const attempts: URL[] = [];
      let starts = 0;
      await page.route("**/*", async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin === baseURL) {
          if (request.method() === "POST" && request.headers()["next-action"]) starts++;
          return route.continue();
        }
        if (url.origin === new URL(stack).origin && url.pathname === "/auth/v1/authorize") {
          attempts.push(url);
          return route.fulfill({ contentType: "text/html", body: "<h1>Simulated authorization</h1>" });
        }
        return route.abort();
      });
      await page.goto(path);
      const button = page.getByRole("button", { name: label });
      await expect(button).toBeEnabled();
      expect(await button.evaluate(el => el.closest("form") === null && el.getBoundingClientRect().height >= 44)).toBe(true);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.getByText("or continue with email")).toBeVisible();
      if (screen === "signup") {
        await expect(page.getByText(/review the Terms and Privacy Policy next/)).toBeVisible();
        await button.dblclick();
      } else {
        await button.focus();
        await expect(button).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(page.getByRole("heading", { name: "Simulated authorization" })).toBeVisible();
      expect(starts).toBe(1);
      expect(attempts).toHaveLength(1);
      const params = attempts[0].searchParams;
      expect(params.get("provider")).toBe("google");
      expect(params.get("prompt")).toBe("select_account");
      expect(params.get("redirect_to")).toBe(baseURL + "/auth/callback");
      expect(params.has("access_type")).toBe(false);
      const cookies = await page.context().cookies(baseURL);
      expect(cookies.find(cookie => cookie.name === "google-destination")).toMatchObject({ httpOnly: true, sameSite: "Lax" });
      await page.goBack();
      await expect(button).toBeEnabled();
      await expect(page.getByLabel("Email", { exact: true })).toBeEditable();
      await page.goto("/auth/callback?error=access_denied");
      await expect(page.getByRole("main").getByRole("alert")).toContainText("Google sign-in wasn’t completed");
      expect(new URL(page.url()).searchParams.get("next")).toBe("/dashboard?intent=edit&source=paste");
      expect((await page.context().cookies(baseURL)).some(c => c.name.startsWith("google-"))).toBe(false);
    });
  }

  test("the recovery hint is visible before entering an address", async ({ page }) => {
    await page.goto("/forgot-password");
    await expect(page.getByText(hint, { exact: true })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Email" })).toHaveValue("");
    await page.goto("/privacy");
    await expect(page.getByRole("heading", { name: "Signing in with Google" })).toBeVisible();
  });

  test("flag off hides Google controls and hints but keeps the policy", async ({ page }) => {
    // Separate Next process, no test bypass in application code.
    const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3101"], {
      env: { ...process.env, GOOGLE_AUTH_ENABLED: "false", AI_PROVIDER: "fake", GROQ_API_KEY: "", GEMINI_API_KEY: "" },
      stdio: "ignore",
    });
    try {
      await expect.poll(async () => {
        if (server.exitCode !== null) throw new Error("Disabled test server exited");
        return fetch("http://127.0.0.1:3101/login").then(r => r.ok, () => false);
      }).toBe(true);
      for (const screen of ["login", "signup"]) {
        await page.goto("http://127.0.0.1:3101/" + screen);
        await expect(page.getByLabel("Email", { exact: true })).toBeVisible();
        await expect(page.getByText(label)).toHaveCount(0);
      }
      await page.goto("http://127.0.0.1:3101/forgot-password");
      await expect(page.getByRole("button", { name: "Send reset link" })).toBeVisible();
      await expect(page.getByText(hint)).toHaveCount(0);
      await page.goto("http://127.0.0.1:3101/privacy");
      await expect(page.getByRole("heading", { name: "Signing in with Google" })).toBeVisible();

      // The CI email account shares its localhost session across both ports.
      if (hasCredentials) {
        await login(page);
        for (const enabled of [true, false]) {
          if (!enabled) await page.goto("http://localhost:3101/dashboard");
          await skipTourIfShown(page);
          await chooseMenuItem(page.getByRole("button", { name: /Account menu for/ }), "Delete account");
          const dialog = page.getByRole("alertdialog", { name: "Delete account?" });
          await expect(dialog).toBeVisible();
          const note = `This deletes your ${PRODUCT_NAME} account and its data however you sign in, with email or Google. Your Google account is not affected.`;
          if (enabled) await expect(dialog).toContainText(note);
          else await expect(dialog).not.toContainText("Your Google account");
          await dialog.getByRole("button", { name: "Cancel" }).click();
          await expect(dialog).toBeHidden();
        }
      }
    } finally {
      server.kill();
    }
  });
});

for (const [category, message] of Object.entries({
  cancelled: "Google sign-in wasn’t completed. Try again or continue with email.",
  unavailable: "Google sign-in is unavailable. Continue with email.",
  callback: "We couldn’t finish Google sign-in. Start again in this browser.",
  network: "We couldn’t connect. Try again or continue with email.",
})) {
  test(`login explains ${category} and removes fragments`, async ({ page }) => {
    await page.goto("/login?auth_error=" + category + "#error_description=discard");
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(message);
    await expect.poll(() => new URL(page.url()).hash).toBe("");
    await expect(page.getByLabel("Email", { exact: true })).toBeEditable();
  });
}
