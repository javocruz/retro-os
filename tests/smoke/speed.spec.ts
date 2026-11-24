// Roadmap M9: the emulator downloads and compiles once per visit, and a PC that has booted once works offline.
import { expect, test, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const bootFreeDos = async (page: Page) => {
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  await page.getByRole("button", { name: "Power off" }).click();
  await expect(page.locator(".v86-screen")).toHaveCount(0);
};

test("the PC emulator's WebAssembly is downloaded once, however many boots", async ({ page }) => {
  const wasmRequests: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith(".wasm")) wasmRequests.push(r.url());
  });
  await page.goto("/?system=freedos");
  await bootFreeDos(page);
  // Where the browser can keep saved machines, start fresh so this is a second cold boot.
  const fresh = page.getByRole("button", { name: "Start fresh instead" });
  if (await fresh.isVisible()) await fresh.click();
  await bootFreeDos(page);
  await page.getByRole("option", { name: /KolibriOS/ }).click();
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  expect(wasmRequests).toHaveLength(1);
});

test("selecting a PC prefetches its emulator before Power on", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(new URL(r.url()).pathname));
  await page.goto("/?system=macos-8.1");
  await page.getByRole("option", { name: /FreeDOS/ }).click();
  await expect.poll(() => requests.some((p) => p.endsWith(".wasm"))).toBe(true);
  await expect.poll(() => requests.includes("/free-images/freedos722.img")).toBe(true);
  // Nothing has booted.
  await expect(page.locator(".stage")).toHaveCount(0);
});

test("a PC that has booted once works offline", async ({ page, context, browserName }) => {
  // Playwright's WebKit can't emulate offline with a service worker in control ("internal error" on reload);
  // the worker itself is the same code Chromium and Firefox run here.
  test.skip(
    browserName === "webkit",
    "offline emulation with service workers is unsupported in Playwright WebKit",
  );
  await page.goto("/?system=freedos");
  // Wait until the service worker controls the page, so this visit's downloads go through it.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) =>
        navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }),
      );
    }
  });
  await bootFreeDos(page);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
  // Cross-origin isolation (needed by the emulators) survives being served from the cache.
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  // Power on or Resume: the saved-state lookup may still be finishing, and either proves the offline boot.
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  await context.setOffline(false);
});

test("opening a file directly doesn't replace the offline launcher", async ({
  page,
  context,
  browserName,
}) => {
  test.skip(
    browserName === "webkit",
    "offline emulation with service workers is unsupported in Playwright WebKit",
  );
  await page.goto("/?system=freedos");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((r) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => r(), { once: true }),
      );
    }
  });
  // Navigate to a non-page file while the worker is in control (it used to be stored as the launcher).
  const other = await context.newPage();
  await other.goto("/sw.js");
  await other.close();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
  await context.setOffline(false);
});

test.describe("when the emulator can't be downloaded", () => {
  // Without a service worker, so the failure comes straight from the network.
  test.use({ serviceWorkers: "block" });

  test("the boot fails with a message instead of hanging", async ({ page }) => {
    await page.route(/\/assets\/v86-[^/]*\.wasm$/, (route) => route.fulfill({ status: 503, body: "busy" }));
    await page.goto("/?system=kolibrios");
    await page.getByRole("button", { name: /Power on|Resume/ }).click();
    await expect(page.getByRole("alert")).toContainText("Could not download the PC emulator (503)", {
      timeout: 15_000,
    });
  });
});
