// Roadmap M8: boot timeline, capability report and error boundaries, checked in a real browser.
import { expect, test } from "@playwright/test";
import { watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("the boot timeline records every phase of a PC boot", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=freedos&debug=perf");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });

  const overlay = page.getByRole("status", { name: "Boot timeline" }).or(page.locator(".perf-overlay"));
  for (const phase of ["power-on", "code-loaded", "assets-loaded", "running", "first-frame"]) {
    await expect(overlay).toContainText(phase);
  }

  // The same phases exist as User Timing marks, in order.
  const marks = await page.evaluate(() =>
    performance
      .getEntriesByType("mark")
      .filter((m) => m.name.startsWith("retroos:boot:freedos:"))
      .map((m) => ({ phase: m.name.split(":").pop(), t: m.startTime })),
  );
  const order = marks.map((m) => m.phase);
  expect(order[0]).toBe("power-on");
  expect(order).toEqual(expect.arrayContaining(["code-loaded", "assets-loaded", "running", "first-frame"]));
  const times = marks.map((m) => m.t);
  expect(times).toEqual([...times].sort((a, b) => a - b));
  assertClean();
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

test("a crash inside a machine is contained and recoverable", async ({ page }) => {
  await page.goto("/?system=freedos&debug=crash-stage");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Something went wrong in FreeDOS");
  // The launcher around it still works.
  await expect(page.getByRole("listbox", { name: "Systems" })).toBeVisible();
  await alert.getByRole("button", { name: "Back to the launcher" }).click();
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
});
