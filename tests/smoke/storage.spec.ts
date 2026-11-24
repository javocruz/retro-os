// Roadmap M10: the storage manager (Storage dialog, space checks) and survival of bad stored data.
import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalScroll, expectNoSeriousA11y, watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Can this browser keep files at all? (Not in WebKit's test sessions.) Same probe as the app's opfsUsable(). */
async function browserCanKeepFiles(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    try {
      const root = await navigator.storage.getDirectory();
      const probe = await root.getFileHandle(".probe-test", { create: true });
      const w = await probe.createWritable();
      await w.write("ok");
      await w.close();
      await root.removeEntry(".probe-test");
      return true;
    } catch {
      return false;
    }
  });
}

/** Write a file into the app's OPFS "states" folder, bypassing the app. */
const putState = (page: Page, name: string, data: string) =>
  page.evaluate(
    async ([n, d]) => {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle("states", { create: true });
      const w = await (await dir.getFileHandle(n!, { create: true })).createWritable();
      await w.write(d!);
      await w.close();
    },
    [name, data],
  );

async function bootFreeDos(page: Page) {
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
}

test("the Storage dialog lists a saved machine and deletes it after a confirm", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=freedos");
  test.skip(!(await browserCanKeepFiles(page)), "this browser can't keep files");

  await bootFreeDos(page);
  await page.getByRole("button", { name: "Power off" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();

  await page.getByRole("button", { name: "Storage" }).click();
  const dialog = page.getByRole("dialog", { name: "Storage" });
  const row = dialog.getByRole("listitem").filter({ hasText: "FreeDOS" });
  await expect(row).toHaveCount(1);
  await expect(dialog).toContainText("Saved machines");
  await expect(dialog).toContainText(/This site uses .* available\)/);
  await expectNoSeriousA11y(page, "storage dialog");

  // At phone width nothing may stick out of the dialog either.
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalScroll(page);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Delete asks first; Cancel changes nothing.
  await row.getByRole("button", { name: "Delete FreeDOS saved machine" }).click();
  await expect(row).toContainText("Delete?");
  await expectNoSeriousA11y(page, "storage dialog confirming");
  await row.getByRole("button", { name: "Cancel" }).click();
  await expect(row).toHaveCount(1);

  await row.getByRole("button", { name: "Delete FreeDOS saved machine" }).click();
  await row.getByRole("button", { name: "Yes" }).click();
  await expect(dialog.getByRole("status")).toContainText("Deleted FreeDOS saved machine.");
  await expect(dialog.getByRole("listitem")).toHaveCount(0);
  await expect(dialog).toContainText("Nothing is saved in this browser yet.");

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Power on" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume" })).toHaveCount(0);
  await assertClean();
});

test("a full browser says so, and the disk image still boots this visit", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.addInitScript(() => {
    // 1 MB free of 1 GB. Some WebKit builds (Linux CI) have no navigator.storage at all; the app then can't
    // keep files, which the canKeep branch below covers.
    if (navigator.storage)
      navigator.storage.estimate = async () => ({ usage: 1023 * 1024 * 1024, quota: 1024 * 1024 * 1024 });
  });
  await page.goto("/?system=windows-98");
  // WebKit's ephemeral test sessions refuse every OPFS file, so the app never reaches its space check and
  // says the browser can't keep images at all. The visit-only boot is the same either way.
  const canKeep = await browserCanKeepFiles(page);
  await page.getByLabel("Choose disk image…").setInputFiles({
    name: "blank.img",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(2 * 1024 * 1024),
  });
  const ready = page.locator(".byo-ready");
  await expect(ready).toContainText("Using blank.img");
  if (canKeep) {
    await expect(ready).toContainText("Not enough space to keep it");
    await expect(ready).toContainText("Storage");
  } else {
    await expect(ready).toContainText("This browser can't keep it");
  }
  await expectNoSeriousA11y(page, "image picker, storage full");

  const power = page.getByRole("button", { name: "Power on" });
  await expect(power).toBeEnabled();
  await power.click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
  await assertClean();
});

test("a running PC's disk image can't be deleted from Storage until it is powered off", async ({ page }) => {
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=windows-98");
  test.skip(!(await browserCanKeepFiles(page)), "this browser can't keep files");
  await page.getByLabel("Choose disk image…").setInputFiles({
    name: "blank.img",
    mimeType: "application/octet-stream",
    buffer: Buffer.alloc(2 * 1024 * 1024),
  });
  await expect(page.locator(".byo-ready")).toContainText("Using blank.img");
  await page.getByRole("button", { name: "Power on" }).click();
  const machine = page.locator(".machine");
  await expect(machine).toHaveAttribute("data-status", "running", { timeout: 30_000 });

  await page.getByRole("button", { name: "Storage" }).click();
  const dialog = page.getByRole("dialog", { name: "Storage" });
  const del = dialog.getByRole("button", { name: "Delete Windows 98 disk image" });
  await expect(del).toBeDisabled();
  await expect(dialog).toContainText("Power off Windows 98 first.");
  await expectNoSeriousA11y(page, "storage dialog, image in use");
  // The machine is untouched: it was not rebooted behind the dialog.
  await expect(machine).toHaveAttribute("data-status", "running");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(machine).toHaveAttribute("data-status", "running");

  await page.getByRole("button", { name: "Power off" }).click();
  await page.getByRole("button", { name: "Storage" }).click();
  await expect(del).toBeEnabled();
  await assertClean();
});

test("corrupt saved-state files boot cleanly instead of crashing", async ({ page }) => {
  // Firefox logs this when the test's own reload cancels storage work still in flight; it isn't an app error.
  const { assertClean } = watchProblems(page, [/InvalidStateError: Navigated away from page/]);
  await page.goto("/?system=freedos");
  test.skip(!(await browserCanKeepFiles(page)), "this browser can't keep files");

  // Garbage metadata next to a stray state file.
  await putState(page, "freedos.json", "{not json");
  await putState(page, "freedos.state", "0123456789");
  await page.reload();
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Power on" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Resume" })).toHaveCount(0);
  await bootFreeDos(page);
  await page.getByRole("button", { name: "Power off" }).click();
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();

  // Good metadata whose state file was cut short: Resume is offered, but the boot falls back to cold.
  await putState(page, "freedos.state", "0123456789");
  await page.reload();
  await bootFreeDos(page);
  await assertClean();
});

test("the Storage dialog says so when nothing is saved", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await browserCanKeepFiles(page)), "this browser can't keep files");
  await page.getByRole("button", { name: "Storage" }).click();
  const dialog = page.getByRole("dialog", { name: "Storage" });
  await expect(dialog).toContainText("Nothing is saved in this browser yet.");
  await expectNoSeriousA11y(page, "empty storage dialog");
});

test("dialogs work from the keyboard while a PC is running", async ({ page }) => {
  await page.goto("/?system=freedos");
  await page.getByRole("button", { name: /Power on|Resume/ }).click();
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
  // The guest holds the keyboard once the screen is clicked.
  await page.locator(".stage-screen").click();
  // A click into the screen may lock the pointer (Firefox), so send the click to the button directly.
  await page.getByRole("button", { name: "Storage" }).dispatchEvent("click");
  const dialog = page.getByRole("dialog", { name: "Storage" });
  await expect(dialog).toBeVisible();

  // The guest's keyboard handler cancels the default action of every key it owns, which is what stops Tab
  // from moving focus. Registered last, this listener sees whether anyone cancelled it.
  await page.evaluate(() => {
    const w = window as unknown as { __tabCancelled?: boolean };
    window.addEventListener("keydown", (e) => {
      if (e.key === "Tab") w.__tabCancelled = e.defaultPrevented;
    });
  });
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => (window as unknown as { __tabCancelled?: boolean }).__tabCancelled)).toBe(
    false,
  );

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
