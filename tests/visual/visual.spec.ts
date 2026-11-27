// Roadmap 11.2: visual regression on the main states. Baselines are Linux-only (fonts differ on macOS), made in
// the Playwright Docker image: `make visual` checks, `make visual-update` rewrites them. CI runs the same image.
import { expect, test, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1280, height: 800 } });

test.beforeEach(({ browserName }) => {
  test.skip(process.platform !== "linux", "baselines are Linux-only; run `make visual`");
  test.skip(browserName !== "chromium", "one engine is enough for layout regressions");
});

/**
 * The pinned container renders the same pixels every run, so the tolerance is tiny: a ratio such as 0.2% would
 * be ~2000 px at this size and miss a recoloured button.
 */
const shot = (page: Page, name: string, mask = [] as ReturnType<Page["locator"]>[]) =>
  // The menu bar clock shows the real time, so it is always masked.
  expect(page).toHaveScreenshot(`${name}.png`, {
    animations: "disabled",
    maxDiffPixels: 50,
    mask: [page.locator(".clock"), ...mask],
  });

test("panel", async ({ page }) => {
  await page.goto("/?system=macos-8.1");
  await expect(page.getByRole("heading", { name: "Mac OS 8.1" })).toBeVisible();
  await shot(page, "panel");
});

test("bring your own disk", async ({ page }) => {
  await page.goto("/?system=windows-98");
  await expect(page.getByLabel("Choose disk image…")).toBeAttached();
  await shot(page, "bring-your-own");
});

test("running", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  // The text cursor blinks on its own timer.
  await shot(page, "running", [page.locator(".v86-screen .cursor")]);
});

test("error", async ({ page }) => {
  await page.goto("/?system=freedos&debug=crash-stage");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.getByRole("alert")).toContainText("Something went wrong");
  await shot(page, "error");
});

test("phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("These machines want a keyboard and a mouse.")).toBeVisible();
  await shot(page, "phone");
});
