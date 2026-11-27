// Browser smoke test: one test.step per SPEC demo-flow step, named "N ...".
// Tests use reduced motion so axe doesn't measure contrast mid-animation (and the CRT effect is skipped).
// FreeDOS really boots here (v86 + the hosted free image: run `make images` first). Mac systems need
// infinitemac.org, so their test only runs with EMBED=1.
import { expect, test, type Page } from "@playwright/test";
import { expectNoHorizontalScroll, expectNoSeriousA11y, watchProblems } from "./helpers";

test.use({ contextOptions: { reducedMotion: "reduce" } });

/** Same probe as the app's opfsUsable(): can this browser keep files at all? (Not in WebKit's test sessions.) */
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

test("demo flow", async ({ page }) => {
  // Firefox logs this when step 6 reloads the page while browser work is still in flight: a navigation
  // artifact, not an app error.
  const { assertClean } = watchProblems(page, [/Navigated away from page/]);
  let canKeep = false;

  await test.step("1 open the launcher", async () => {
    await page.goto("/");
    canKeep = await browserCanKeepFiles(page);
    await expect(page.getByRole("heading", { name: "Mac OS 8.1" })).toBeVisible();
    await expect(page.getByRole("listbox", { name: "Systems" })).toBeVisible();
    await expect(page).toHaveURL(/system=macos-8\.1/);
    await expectNoSeriousA11y(page, "launcher");
  });

  await test.step("2 move along the timeline with the keyboard", async () => {
    await page.getByRole("option", { name: /Mac OS 8\.1/ }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("option", { selected: true })).toHaveAccessibleName(/Windows 98/);
    await expect(page.getByRole("heading", { name: "Windows 98" })).toBeVisible();
    await page.keyboard.press("Home");
    await expect(page.getByRole("heading", { name: "System 1" })).toBeVisible();
  });

  await test.step("3 power on FreeDOS and see it boot", async () => {
    await page.getByRole("option", { name: /FreeDOS/ }).click();
    await page.getByRole("button", { name: "Power on" }).click();
    await expect(page.getByRole("toolbar", { name: "FreeDOS controls" })).toBeVisible();
    await expect(page.locator(".v86-text")).toContainText("FreeDOS", { timeout: 30_000 });
    await expect(page.getByRole("option", { name: /FreeDOS.*running/ })).toBeVisible();
  });

  await test.step("4 use it, power off, and resume where you left off", async () => {
    const screen = page.locator(".v86-text");
    await expect(screen).toContainText("A:\\>", { timeout: 30_000 });
    await page.locator(".stage-screen").click();
    await page.keyboard.type("echo resume-check", { delay: 30 });
    await page.keyboard.press("Enter");
    await expect(screen).toContainText("resume-check");

    // The click may have locked the pointer to the machine (Linux CI grants it): hold Esc to get it back.
    await expect(page.getByText("Hold Esc to release keyboard and mouse", { exact: true })).toBeVisible();
    await page.keyboard.down("Escape");
    await page.waitForTimeout(1_000);
    await page.keyboard.up("Escape");
    await expect(
      page.getByText("Click the screen, or press Enter on it, to use it", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Power off" }).click();
    await expect(page.getByRole("heading", { name: "FreeDOS" })).toBeVisible();
    await expect(page.locator(".v86-screen")).toHaveCount(0);
    if (!canKeep) {
      // No storage here: nothing to resume, and the panel must not pretend otherwise.
      await expect(page.getByRole("button", { name: "Power on" })).toBeVisible();
      return;
    }
    await expect(page.getByText(/Picks up where you left off/)).toBeVisible();

    await page.getByRole("button", { name: "Resume" }).click();
    await expect(page.locator(".v86-text")).toContainText("resume-check", { timeout: 15_000 });
    await page.getByRole("button", { name: "Power off" }).click();

    // Start fresh throws the saved state away.
    await page.getByRole("button", { name: "Start fresh instead" }).click();
    await expect(page.getByRole("button", { name: "Power on" })).toBeVisible();
  });

  await test.step("5 bring your own disk image", async () => {
    await page.getByRole("option", { name: /Windows 98/ }).click();
    const power = page.getByRole("button", { name: "Power on" });
    await expect(power).toBeDisabled();

    // A wrong pick is refused with a reason.
    await page.getByLabel("Choose disk image…").setInputFiles({
      name: "win98.zip",
      mimeType: "application/zip",
      buffer: Buffer.alloc(4 * 1024 * 1024),
    });
    await expect(page.getByRole("alert")).toContainText("archive");

    // A plausible image is kept and enables Power on. (Blank, so the BIOS reports no bootable disk.)
    await page.getByLabel("Choose disk image…").setInputFiles({
      name: "blank.img",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(4 * 1024 * 1024),
    });
    await expect(page.locator(".byo-ready")).toContainText("Using blank.img");
    await expect(power).toBeEnabled();
    await power.click();
    await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
    await page.getByRole("button", { name: "Power off" }).click();
  });

  await test.step("6 the image survives a reload, then can be forgotten", async () => {
    if (!canKeep) {
      await expect(page.locator(".byo-ready")).toContainText("can't keep it");
      return;
    }
    await page.reload();
    await expect(page.getByRole("heading", { name: "Windows 98" })).toBeVisible();
    await expect(page.locator(".byo-ready")).toContainText("Using blank.img");
    await page.getByRole("button", { name: "Forget this image" }).click();
    await expect(page.getByLabel("Choose disk image…")).toBeAttached();
    await expect(page.getByRole("button", { name: "Power on" })).toBeDisabled();
  });

  await test.step("7 about and legal dialogs", async () => {
    await page.getByRole("button", { name: "About" }).click();
    const about = page.getByRole("dialog", { name: "About" });
    await expect(about).toContainText("Infinite Mac");
    await expectNoSeriousA11y(page, "about dialog");
    await page.keyboard.press("Escape");
    await expect(about).toBeHidden();
    await page.getByRole("button", { name: "Legal" }).click();
    await expect(page.getByRole("dialog", { name: "Legal" })).toContainText(
      "We host no Apple or Microsoft software",
    );
    await expect(page.getByRole("link", { name: "send a takedown request" })).toHaveAttribute(
      "href",
      /issues\/new\?template=takedown\.yml$/,
    );
    await page.getByRole("button", { name: "Close" }).click();
  });

  await assertClean();
});

test("phone layout", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("These machines want a keyboard and a mouse.")).toBeVisible();
  await expectNoHorizontalScroll(page);
  await expectNoSeriousA11y(page, "launcher 390px");
});

test("a deep link selects a system but never boots it", async ({ page }) => {
  await page.goto("/?system=macos-9.2.2");
  await expect(page.getByRole("heading", { name: "Mac OS 9.2.2" })).toBeVisible();
  await expect(page.locator("iframe")).toHaveCount(0);
  await page.goto("/?system=not-a-system");
  await expect(page.getByRole("heading", { name: "Mac OS 8.1" })).toBeVisible();
});

// Every Mac and NeXT once (launch stress test). Heavy systems download hundreds of MB, so they get longer.
for (const [id, minutes] of [
  ["system-1", 1],
  ["macos-7.5.3", 2],
  ["macos-8.1", 2],
  ["macos-9.2.2", 2],
  ["nextstep-3.3", 4],
  ["macosx-10.4", 4],
] as const) {
  test(`${id} boots through the Infinite Mac embed`, async ({ page }) => {
    test.skip(!process.env.EMBED, "needs infinitemac.org; run with EMBED=1");
    test.setTimeout((minutes + 1) * 60_000);
    await page.goto(`/?system=${id}`);
    await page.getByRole("button", { name: "Power on" }).click();
    await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", {
      timeout: minutes * 60_000,
    });
    await page.getByRole("button", { name: "Power off" }).click();
    await expect(page.locator("iframe.machine-frame")).toHaveCount(0);
  });
}
