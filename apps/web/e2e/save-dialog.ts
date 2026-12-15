import { expect, type Page, type TestInfo } from "@playwright/test";

/** Check the real dialog before and after disclosure, including the smallest mobile layout. */
export async function checkTailoringDialog(page: Page, info: TestInfo, kind: "save" | "drafts" = "save") {
  const original = page.viewportSize()!;
  const dialog = page.getByRole("dialog", { name: kind === "drafts" ? "I know Jest" : "Save as a new resume?" });
  const body = dialog.locator("[data-dialog-body]");
  const bounds = () => dialog.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    const header = el.querySelector('[data-slot="dialog-header"]')!.getBoundingClientRect();
    const footer = el.querySelector('[data-slot="dialog-footer"]')!.getBoundingClientRect();
    return {
      top: rect.top, bottom: rect.bottom, header: header.top, footer: footer.bottom,
      fits: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight
        && rect.height <= innerHeight * 0.85 + 1 && header.top >= rect.top && footer.bottom <= rect.bottom + 1
        && el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1
        && document.documentElement.scrollWidth <= innerWidth,
    };
  });
  for (const [width, height] of [[1280, 720], [1920, 1080], [375, 667]] as const) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await body.evaluate((el) => { el.scrollTop = 0; });
    await expect.poll(async () => (await bounds()).fits).toBe(true);
    const initial = await bounds();
    const capture = async (state: string) => info.attach(`${kind}-${width}-${state}`, {
      body: await page.screenshot({ path: info.outputPath(`${kind}-${width}-${state}.png`), animations: "disabled" }), contentType: "image/png",
    });
    await expect(dialog.getByRole("heading")).toBeInViewport({ ratio: 1 });
    const actions = dialog.locator('[data-slot="dialog-footer"]').getByRole("button");
    expect(await actions.count()).toBeGreaterThan(0);
    for (const button of await actions.all()) await expect(button).toBeInViewport({ ratio: 1 });
    if (kind === "drafts") {
      await expect(dialog.getByRole("group", { name: /Start from a draft/ })).toBeVisible();
      expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
      expect(await bounds()).toEqual(initial);
      await capture("shown");
      continue;
    }
    await capture("summary");
    await dialog.getByText("Show all", { exact: true }).click();
    await expect(dialog.getByRole("list", { name: "Change details" })).toBeVisible();
    await expect.poll(bounds).toEqual(initial);
    expect(await body.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await capture("expanded");
    await body.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    expect(await bounds()).toEqual(initial);
    await dialog.getByText("Show less", { exact: true }).click();
    expect(await bounds()).toEqual(initial);
  }
  await page.setViewportSize(original);
}
