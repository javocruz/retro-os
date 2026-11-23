// HANDBOOK M3 / SPEC: switching between systems ten times must not leak the previous machines.
// Counts live emulator memories through the Chrome DevTools Protocol, so it runs in Chromium only.
import { expect, test } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });

test("ten switches between two PCs leave no emulator behind", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "uses the Chrome DevTools Protocol");
  test.setTimeout(240_000);
  const cdp = await page.context().newCDPSession(page);

  /** Live WebAssembly.Memory objects after a forced GC (v86 holds a fixed number per machine). */
  const liveWasmMemories = async () => {
    // Everything the probe touches goes in one object group that is released afterwards; otherwise
    // DevTools itself keeps the found memories alive and the probe reports its own leak.
    const objectGroup = "leak-check";
    const { result: proto } = await cdp.send("Runtime.evaluate", {
      expression: "WebAssembly.Memory.prototype",
      objectGroup,
    });
    const { objects } = await cdp.send("Runtime.queryObjects", {
      prototypeObjectId: proto.objectId!,
      objectGroup,
    });
    const { result } = await cdp.send("Runtime.callFunctionOn", {
      objectId: objects.objectId!,
      functionDeclaration: "function () { return this.length; }",
      returnByValue: true,
      objectGroup,
    });
    await cdp.send("Runtime.releaseObjectGroup", { objectGroup });
    return result.value as number;
  };
  const jsHeapMb = async () => {
    await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize } = await cdp.send("Runtime.getHeapUsage");
    return usedSize / 1024 / 1024;
  };

  let perMachine: number | undefined;
  const counts: number[] = [];
  const bootAndLeave = async (option: RegExp, screenText?: string) => {
    await page.getByRole("option", { name: option }).click();
    await page.getByRole("button", { name: /Power on|Resume/ }).click();
    await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
    if (screenText) await expect(page.locator(".v86-text")).toContainText(screenText, { timeout: 30_000 });
    perMachine ??= await liveWasmMemories();
    // Never more than one machine's worth alive for long: the previous one is destroyed (asynchronously).
    await expect.poll(liveWasmMemories, { timeout: 15_000 }).toBeLessThanOrEqual(perMachine);
    counts.push(await liveWasmMemories());
    await page.getByRole("button", { name: "Power off" }).click();
    await expect(page.locator(".v86-screen")).toHaveCount(0);
  };

  await page.goto("/?system=freedos");
  expect(await liveWasmMemories()).toBe(0);
  await bootAndLeave(/FreeDOS/, "A:\\>");
  const heapBefore = await jsHeapMb();

  for (let i = 0; i < 5; i++) {
    await bootAndLeave(/KolibriOS/);
    await bootAndLeave(/FreeDOS/, "A:\\>");
  }

  // Destroyed machines must be collectable: no emulator memory left once everything is off.
  await expect.poll(liveWasmMemories, { timeout: 15_000 }).toBe(0);
  const heapAfter = await jsHeapMb();
  console.log(`live v86 memories while running, per boot: ${counts.join(" ")}`);
  console.log(`JS heap: ${heapBefore.toFixed(1)} MB before, ${heapAfter.toFixed(1)} MB after 10 switches`);
  expect(heapAfter - heapBefore).toBeLessThan(20);
});
