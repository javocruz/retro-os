// Roadmap 11.5: the whole demo flow without a mouse, with axe on every state and dialog it passes through.
// Every action here is a key press; locators only check where focus is and what is on screen.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { expectNoSeriousA11y, watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

const isFocused = (target: Locator) => target.evaluate((el) => el === document.activeElement);

// Safari (and Playwright's WebKit) skips buttons on Tab unless the user turns on "Press Tab to highlight each
// item"; Option+Tab reaches everything, and that is what keyboard users there press.
let tab = "Tab";
test.beforeEach(({ browserName }) => {
  tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
});

/**
 * Press Tab until `target` has focus, then Shift+Tab if it never did (`back` starts with Shift+Tab). Both
 * directions are needed: after the last control Firefox moves focus into its own toolbar, not back to the top.
 */
async function tabTo(page: Page, target: Locator, { back = false, max = 30 } = {}) {
  await expect(target).toBeVisible();
  for (const reverse of [back, !back]) {
    for (let i = 0; i < max; i++) {
      if (await isFocused(target)) return;
      await page.keyboard.press(reverse ? tab.replace("Tab", "Shift+Tab") : tab);
    }
  }
  expect(await isFocused(target), "not reachable with Tab or Shift+Tab").toBe(true);
}

/** Arrow along the timeline until the selected system matches `name`. */
async function arrowTo(page: Page, name: RegExp) {
  const selected = page.getByRole("option", { selected: true });
  await page.keyboard.press("Home");
  for (let i = 0; i < 20 && !name.test(await selected.innerText()); i++)
    await page.keyboard.press("ArrowRight");
  await expect(selected).toHaveAccessibleName(name);
}

/** Hold Esc long enough to take the keyboard back from a machine (ESC_HOLD_MS is 800). */
async function holdEsc(page: Page) {
  await page.keyboard.down("Escape");
  await page.waitForTimeout(1_000);
  await page.keyboard.up("Escape");
}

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

test("the demo flow works with the keyboard alone", async ({ page }) => {
  const { assertClean } = watchProblems(page, [/Navigated away from page/]);
  await page.goto("/");
  const canKeep = await browserCanKeepFiles(page);
  const powerOn = page.getByRole("button", { name: "Power on" });
  const powerOff = page.getByRole("button", { name: "Power off" });
  const screen = page.getByRole("application", { name: "FreeDOS screen" });
  const text = page.locator(".v86-text");

  await test.step("reach the timeline and choose FreeDOS", async () => {
    await tabTo(page, page.getByRole("option", { selected: true }));
    await arrowTo(page, /FreeDOS/);
    await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
  });

  await test.step("power on, take the keyboard, use the machine", async () => {
    await tabTo(page, powerOn);
    await page.keyboard.press("Enter");
    await expect(text).toContainText("A:\\>", { timeout: 30_000 });
    await expectNoSeriousA11y(page, "running");

    await tabTo(page, screen);
    const prompts = async () => ((await text.innerText()).match(/A:\\>/g) ?? []).length;
    const before = await prompts();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Hold Esc to release keyboard and mouse", { exact: true })).toBeVisible();
    // The Enter that hands over the keyboard must not reach the guest (it would print a fresh prompt).
    await page.waitForTimeout(500);
    expect(await prompts(), "the capturing Enter reached the guest").toBe(before);
    await page.keyboard.type("echo keys-only", { delay: 30 });
    await page.keyboard.press("Enter");
    await expect(text).toContainText("keys-only");
  });

  await test.step("give the keyboard back, then power off", async () => {
    await holdEsc(page);
    await expect(
      page.getByText("Click the screen, or press Enter on it, to use it", { exact: true }),
    ).toBeVisible();
    // Released: Tab moves through the page again instead of going to the guest.
    await tabTo(page, powerOff, { back: true });
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
    await expectNoSeriousA11y(page, "powered off");
    if (!canKeep) return;
    await tabTo(page, page.getByRole("button", { name: "Start fresh instead" }));
    await page.keyboard.press("Enter");
    await expect(powerOn).toBeVisible();
  });

  await test.step("bring your own disk image", async () => {
    await tabTo(page, page.getByRole("option", { selected: true }), { back: true });
    await arrowTo(page, /Windows 98/);
    const picker = page.getByLabel("Choose disk image…");
    await tabTo(page, picker);
    await expectNoSeriousA11y(page, "image picker");

    let chooser = page.waitForEvent("filechooser");
    await page.keyboard.press("Space");
    await (
      await chooser
    ).setFiles({ name: "win98.zip", mimeType: "application/zip", buffer: Buffer.alloc(4 * 1024 * 1024) });
    await expect(page.getByRole("alert")).toContainText("archive");
    await expectNoSeriousA11y(page, "image refused");

    await tabTo(page, picker);
    chooser = page.waitForEvent("filechooser");
    await page.keyboard.press("Space");
    await (
      await chooser
    ).setFiles({
      name: "blank.img",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(4 * 1024 * 1024),
    });
    await expect(page.locator(".byo-ready")).toContainText("Using blank.img");
    await expectNoSeriousA11y(page, "image ready");
    await tabTo(page, page.getByRole("button", { name: "Forget this image" }), { back: true });
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Choose disk image…")).toBeAttached();
  });

  await test.step("about and legal dialogs open, close and give focus back", async () => {
    for (const name of ["About", "Legal"]) {
      const opener = page.getByRole("button", { name });
      await tabTo(page, opener);
      await page.keyboard.press("Enter");
      const dialog = page.getByRole("dialog", { name });
      await expect(dialog).toBeVisible();
      await expectNoSeriousA11y(page, `${name} dialog`);
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      expect(await isFocused(opener), `focus returns to ${name}`).toBe(true);
    }
  });

  await assertClean();
});

test("a frozen machine's prompt takes focus and Restart works from the keyboard", async ({ page }) => {
  await page.goto("/?system=freedos&debug=freeze");
  await tabTo(page, page.getByRole("button", { name: /Power on|Resume/ }));
  await page.keyboard.press("Enter");
  const overlay = page.getByRole("alert").filter({ hasText: "This machine seems frozen" });
  await expect(overlay).toBeVisible({ timeout: 30_000 });
  expect(await isFocused(overlay), "the prompt takes focus").toBe(true);
  await expectNoSeriousA11y(page, "frozen prompt");
  await tabTo(page, overlay.getByRole("button", { name: "Restart" }));
  await page.keyboard.press("Enter");
  await expect(overlay).toHaveCount(0);
  await expect(page.locator(".v86-text")).toContainText("A:\\>", { timeout: 30_000 });
});

test("a crashed machine can be left from the keyboard", async ({ page }) => {
  await page.goto("/?system=freedos&debug=crash-stage");
  await tabTo(page, page.getByRole("button", { name: /Power on|Resume/ }));
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert");
  await expect(alert).toContainText("Something went wrong in FreeDOS");
  await expectNoSeriousA11y(page, "crash");
  await tabTo(page, alert.getByRole("button", { name: "Back to the launcher" }));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
});

test("Tab never gets stuck inside a Mac screen", async ({ page }) => {
  // Infinite Mac's frame is cross-origin: it swallows Tab and hides keys, so the frame must stay out of the tab order.
  test.skip(!process.env.EMBED, "needs infinitemac.org; run with EMBED=1");
  test.setTimeout(120_000);
  await page.goto("/?system=system-1");
  await tabTo(page, page.getByRole("button", { name: "Power on" }));
  await page.keyboard.press("Enter");
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 90_000 });
  await expect(page.getByText("Click the screen to use it; click outside it to leave")).toBeVisible();
  await expect(page.getByRole("application")).toHaveCount(0);

  const powerOff = page.getByRole("button", { name: "Power off" });
  const inFrame = () => page.evaluate(() => document.activeElement?.tagName === "IFRAME");
  await tabTo(page, powerOff);
  for (const key of [tab, tab, tab, tab, tab, tab, tab, tab]) {
    await page.keyboard.press(key);
    expect(await inFrame(), "focus entered the Mac frame").toBe(false);
  }
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(tab.replace("Tab", "Shift+Tab"));
    expect(await inFrame(), "focus entered the Mac frame").toBe(false);
  }
  await tabTo(page, powerOff);
});
