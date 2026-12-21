import { spawn } from "node:child_process";
import { expect, test } from "./fixtures";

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

  test("flag off hides both buttons on the same build", async ({ page }) => {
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
