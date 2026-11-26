// Roadmap M10: pause in the background (10.5), frozen-guest watchdog (10.4) and Infinite Mac health (10.3).
// The Mac tests fail before any Infinite Mac page loads, so they need no real network.
import { expect, test, type Page } from "@playwright/test";
import { watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const powerOn = (page: Page) => page.getByRole("button", { name: /Power on|Resume/ }).click();

/** Pretend the tab went to the background (or came back): override what the page reads and fire the event. */
const setTabHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (h ? "hidden" : "visible"),
    });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test("a PC pauses while the tab is hidden and resumes when it comes back", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=freedos");
  await powerOn(page);
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  const machine = page.locator(".machine");
  await expect(machine).not.toHaveAttribute("data-paused", /.*/);

  await setTabHidden(page, true);
  await expect(machine).toHaveAttribute("data-paused", "true");
  await expect(page.getByText("Paused while this tab is in the background")).toBeVisible();
  // v86 stops on its next tick; resuming before that never restarts it, which hid a bug on fast machines.
  await page.waitForTimeout(500);

  await setTabHidden(page, false);
  await expect(machine).not.toHaveAttribute("data-paused", /.*/);
  await expect(machine).toHaveAttribute("data-status", "running");
  await expect(machine).not.toHaveAttribute("data-frozen", /.*/);

  // The guest really executes again: it answers a command.
  await page.locator(".stage-screen").click();
  await page.keyboard.type("echo alive-again", { delay: 30 });
  await page.keyboard.press("Enter");
  await expect(page.locator(".v86-text")).toContainText("alive-again");
  await assertClean();
});

test("a frozen guest gets a Restart prompt, and Restart boots a healthy machine", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  // debug=freeze stops the emulator behind the UI's back and shortens the watchdog window (see debug.ts).
  await page.goto("/?system=freedos&debug=freeze");
  await powerOn(page);
  const overlay = page.getByRole("alert").filter({ hasText: "This machine seems frozen" });
  await expect(overlay).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".machine")).toHaveAttribute("data-frozen", "true");

  await overlay.getByRole("button", { name: "Restart" }).click();
  await expect(overlay).toHaveCount(0);
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  // The second machine is not frozen: the prompt stays away.
  await page.waitForTimeout(3_000);
  await expect(overlay).toHaveCount(0);
  await assertClean();
});

test("Keep waiting dismisses the prompt, which returns if the guest is still stuck", async ({ page }) => {
  await page.goto("/?system=freedos&debug=freeze");
  await powerOn(page);
  const overlay = page.getByRole("alert").filter({ hasText: "This machine seems frozen" });
  await expect(overlay).toBeVisible({ timeout: 30_000 });
  await overlay.getByRole("button", { name: "Keep waiting" }).click();
  await expect(overlay).toHaveCount(0);
  await expect(overlay).toBeVisible({ timeout: 10_000 });
});

test("a Mac says it needs a connection when the visitor is offline, and the controls still work", async ({
  page,
  context,
}) => {
  await page.goto("/?system=system-1");
  await context.setOffline(true);
  await powerOn(page);
  const alert = page.getByRole("alert").filter({ hasText: "could not start" });
  await expect(alert).toContainText("You're offline");
  await expect(alert).toContainText("PCs (FreeDOS, KolibriOS) work offline");

  // Recoverable: Restart tries again, and the era arrows still move on.
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(alert).toContainText("You're offline");
  // Next era leaves the failed Mac (the next system on the timeline is a bring-your-own PC).
  await page.getByRole("button", { name: "Next era" }).click();
  await expect(page.getByRole("heading", { name: "Windows 3.1" })).toBeVisible();
});

test("a Mac says Infinite Mac can't be reached when it is down", async ({ page }) => {
  const { problems } = watchProblems(page, [/ERR_CONNECTION_REFUSED/]);
  await page.route("https://infinitemac.org/**", (route) => route.abort("connectionrefused"));
  // WebKit lets some aborted-route fetches through as opaque successes, so make the probe's failure explicit.
  await page.addInitScript(() => {
    const realFetch = window.fetch.bind(window);
    window.fetch = (input, init) =>
      String(input instanceof Request ? input.url : input).startsWith("https://infinitemac.org/")
        ? Promise.reject(new TypeError("Failed to fetch"))
        : realFetch(input, init);
  });
  // short-timeouts: the verdict comes at the soft timeout, 1.5 s here instead of 20 s (see debug.ts).
  await page.goto("/?system=system-1&debug=short-timeouts");
  await powerOn(page);
  const alert = page.getByRole("alert").filter({ hasText: "could not start" });
  await expect(alert).toContainText("Infinite Mac can't be reached right now", { timeout: 10_000 });
  await expect(page.getByRole("button", { name: "Restart" })).toBeEnabled();
  await page.getByRole("button", { name: "Power off" }).click();
  await expect(page.getByRole("button", { name: /Power on|Resume/ })).toBeVisible();
  // The refused probe and frame (console text carries no URL, hence the ignore above) are exactly what this test provokes; anything else is still a failure.
  expect(problems.filter((p) => !p.includes("infinitemac.org"))).toEqual([]);
});
