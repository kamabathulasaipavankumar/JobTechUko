import { test, expect } from "@playwright/test";

test.skip(({ baseURL }) => baseURL !== "http://127.0.0.1:3197", "Local development build only");
for (const direction of ["Editorial", "Bright", "Product"]) {
  for (const width of [375, 1280]) {
    test(direction + " at " + width, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 800 });
      await page.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1"
        ? route.continue() : route.abort());
      await page.goto("/design-lab");
      await page.getByRole("button", { name: direction }).click();
      const lab = page.getByRole("main");
      await expect(lab).toHaveAttribute("data-direction", direction);
      await expect(page.getByRole("button", { name: direction })).toHaveCSS("min-height", "44px");
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images).filter(i => i.clientWidth).map(i => i.decode()));
      });
      const save = async (state: string, fullPage = false) => {
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.screenshot({
          path: "test-results/design-lab/" + direction.toLowerCase() + "-" + width + "-" + state + ".png",
          animations: "disabled", fullPage, style: "nextjs-portal { display: none }",
        });
      };
      await save("page", true);
      await page.getByRole("link", { name: "Explore the workspace" }).click();
      await expect(page.locator("#workspace")).toHaveAttribute("data-revealed", "true");
      await save("workspace");
      const opener = page.getByRole("button", { name: "Rename resume" });
      await opener.click();
      const dialog = page.getByRole("dialog", { name: "Rename resume" });
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveCSS("transition-property", "transform, opacity");
      await expect(dialog.getByRole("button", { name: "Save title" })).toBeInViewport({ ratio: 1 });
      await save("dialog");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await opener.click();
      await dialog.getByLabel("Resume title").fill("Campus applications");
      await dialog.getByRole("button", { name: "Save title" }).click();
      await expect(dialog).toBeHidden();
      await expect(opener).toHaveText("Campus applications");
      await expect(page.getByRole("article")).toContainText("Campus applications");
    });
  }
}
