// Roadmap M8: boot timeline, capability report and error boundaries, checked in a real browser.
import { expect, test, type Page } from "@playwright/test";
import { watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Record when every real click happens (capturing listener, so before React's handlers run). */
const recordClicks = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __clicks: number[] };
    w.__clicks = [];
    // performance.now() at dispatch, not event.timeStamp: WebKit's timeStamp uses a different clock.
    document.addEventListener("click", () => w.__clicks.push(performance.now()), true);
  });
const lastClick = (page: Page) =>
  page.evaluate(() => (window as unknown as { __clicks: number[] }).__clicks.at(-1)!);

const phases = (page: Page, systemId: string) =>
  page.evaluate(
    (id) =>
      performance
        .getEntriesByType("mark")
        .filter((m) => m.name.startsWith(`retroos:boot:${id}:`))
        .map((m) => m.name.split(":").pop()),
    systemId,
  );

test("a cold PC boot records every phase, in order, from the click", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=freedos&debug=perf");
  await recordClicks(page);
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  const clickedAt = await lastClick(page);
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });

  await expect
    .poll(() => phases(page, "freedos"))
    .toEqual(["power-on", "code-loaded", "assets-loaded", "running", "desktop"]);
  // power-on is the click itself, not the moment the machine mounted.
  const powerOn = await page.evaluate(
    () => performance.getEntriesByName("retroos:boot:freedos:power-on")[0]!.startTime,
  );
  expect(Math.abs(powerOn - clickedAt)).toBeLessThan(50);

  const overlay = page.locator(".perf-overlay");
  for (const p of ["code-loaded", "assets-loaded", "running", "desktop"])
    await expect(overlay).toContainText(p);
  // The debug switch was read at startup and removed from the address bar.
  expect(new URL(page.url()).searchParams.has("debug")).toBe(false);
  await assertClean();
});

test("the overlay stays hidden without the debug flag", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await expect(page.locator(".perf-overlay")).toHaveCount(0);
});

test("About reports what this browser can do", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "About" }).click();
  const about = page.getByRole("dialog", { name: "About" });
  await expect(about).toContainText("WebAssembly: yes");
  await expect(about).toContainText("Cross-origin isolation: yes");
  await expect(about).toContainText("SharedArrayBuffer: yes");
  await expect(about.getByText(/Keeps disks and saved machines: (yes|no)/)).toBeAttached();
});

test("without WebAssembly, machines refuse cleanly instead of failing mid-boot", async ({ page }) => {
  await page.addInitScript(() => {
    delete (globalThis as { WebAssembly?: unknown }).WebAssembly;
  });
  await page.goto("/?system=freedos");
  await expect(page.getByRole("status").filter({ hasText: "can't run WebAssembly" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Power on" })).toBeDisabled();
  // Enter on the timeline doesn't start it either.
  await page.getByRole("option", { name: /FreeDOS/ }).press("Enter");
  await expect(page.locator(".stage")).toHaveCount(0);
});

test("without cross-origin isolation, the panel warns about slow mode", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(globalThis, "crossOriginIsolated", { get: () => false }),
  );
  await page.goto("/?system=freedos");
  await expect(page.getByRole("status").filter({ hasText: "slower mode" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Power on|Resume/ })).toBeEnabled();
});

test("a crash inside a machine is contained and recoverable", async ({ page }) => {
  await page.goto("/?system=freedos&debug=crash-stage");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Something went wrong in FreeDOS");
  await expect(page.getByRole("listbox", { name: "Systems" })).toBeVisible();
  await alert.getByRole("button", { name: "Back to the launcher" }).click();
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
});

test("a crash in the panel is contained and the timeline keeps working", async ({ page }) => {
  await page.goto("/?system=freedos&debug=crash-panel");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Something went wrong in this panel");
  await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
  await page.getByRole("option", { name: /KolibriOS/ }).click();
  await expect(page).toHaveURL(/system=kolibrios/);
  await expect(page.getByRole("option", { name: /KolibriOS/ })).toHaveAttribute("aria-selected", "true");
});

test("full screen survives switching to another era", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "fullscreen in headless Firefox/WebKit is unreliable");
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await page.getByRole("button", { name: "Full screen" }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.className)).toBe("stage");
  // The next era after FreeDOS is NeXTSTEP: the stage must stay mounted, so full screen stays on.
  await page.getByRole("button", { name: "Next era" }).click();
  await expect(page.getByRole("toolbar", { name: "NeXTSTEP 3.3 controls" })).toBeVisible();
  expect(await page.evaluate(() => document.fullscreenElement?.className)).toBe("stage");
});

test("assets-loaded waits for the BIOS and the disk, not just the emulator", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  const { assets, disk } = await page.evaluate(() => ({
    assets: performance.getEntriesByName("retroos:boot:freedos:assets-loaded")[0]!.startTime,
    disk: (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).find((r) =>
      r.name.endsWith("/free-images/freedos722.img"),
    )!.responseEnd,
  }));
  expect(assets).toBeGreaterThanOrEqual(disk - 1);
});

test("a restart doesn't follow the visitor to the next era", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await page.getByRole("button", { name: "Restart" }).click();
  await page.waitForTimeout(1_500);
  await recordClicks(page);
  await page.getByRole("button", { name: "Next era" }).click();
  const clickedAt = await lastClick(page);
  await expect(page.getByRole("toolbar", { name: "NeXTSTEP 3.3 controls" })).toBeVisible();
  const powerOn = await page.evaluate(
    () => performance.getEntriesByName("retroos:boot:nextstep-3.3:power-on")[0]!.startTime,
  );
  expect(Math.abs(powerOn - clickedAt)).toBeLessThan(50);
});

test("a disk-image error doesn't carry over to another system's panel", async ({ page }) => {
  await page.goto("/?system=windows-95");
  await page.getByLabel("Choose disk image…").setInputFiles({
    name: "x.img",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(5),
  });
  await expect(page.getByRole("alert")).toContainText("512-byte sectors");
  await page.getByRole("option", { name: /Windows 98/ }).click();
  await expect(page.getByRole("heading", { name: "Windows 98" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("returning to a restarted system resumes it and times the boot from the return click", async ({
  page,
}) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  // Leave a mark only the saved state can bring back.
  await page.locator(".stage-screen").click();
  await page.keyboard.type("echo came-back", { delay: 30 });
  await page.keyboard.press("Enter");
  await expect(page.locator(".v86-text")).toContainText("came-back");
  await page.keyboard.down("Escape");
  await page.waitForTimeout(1_000);
  await page.keyboard.up("Escape");

  await page.getByRole("button", { name: "Next era" }).click(); // saves FreeDOS, goes to NeXTSTEP
  await expect(page.getByRole("toolbar", { name: "NeXTSTEP 3.3 controls" })).toBeVisible();
  await recordClicks(page);
  await page.getByRole("button", { name: "Previous era" }).click();
  const backAt = await lastClick(page);
  await expect(page.getByRole("toolbar", { name: "FreeDOS controls" })).toBeVisible();

  const canKeep = await page.evaluate(async () => {
    try {
      await (await navigator.storage.getDirectory()).getDirectoryHandle("states");
      return true;
    } catch {
      return false;
    }
  });
  if (canKeep) await expect(page.locator(".v86-text")).toContainText("came-back", { timeout: 15_000 });
  const powerOns = await page.evaluate(() =>
    performance.getEntriesByName("retroos:boot:freedos:power-on").map((m) => m.startTime),
  );
  expect(Math.abs(powerOns.at(-1)! - backAt)).toBeLessThan(50);
});

test("picking another system while one runs switches the running one off", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  await page.keyboard.down("Escape");
  await page.waitForTimeout(1_000);
  await page.keyboard.up("Escape");

  await page.getByRole("option", { name: /KolibriOS/ }).click();
  await expect(page.getByRole("toolbar", { name: "FreeDOS controls" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "KolibriOS" })).toBeVisible();
  await expect(page.getByRole("option", { name: /running/ })).toHaveCount(0);
});
