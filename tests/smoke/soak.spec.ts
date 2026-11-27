// Roadmap 11.3: soak tests. 100 switches must leave nothing behind: no Infinite Mac frames or message listeners
// after Macs, no emulator memory after PCs, and a flat JS heap. Slow, so they only run with SOAK=1 (make soak,
// nightly workflow). Chromium only: they count objects and listeners through the Chrome DevTools Protocol.
import { expect, test, type CDPSession, type Page } from "@playwright/test";

test.use({ contextOptions: { reducedMotion: "reduce" } });
test.skip(!process.env.SOAK, "slow; run with SOAK=1 (make soak)");

const SWITCHES = 100;

async function jsHeapMb(cdp: CDPSession) {
  await cdp.send("HeapProfiler.collectGarbage");
  const { usedSize } = await cdp.send("Runtime.getHeapUsage");
  return usedSize / 1024 / 1024;
}

/** "message" listeners on the launcher's window (Infinite Mac adds one per boot and must remove it). */
async function windowMessageListeners(cdp: CDPSession) {
  const objectGroup = "soak-listeners";
  const { result } = await cdp.send("Runtime.evaluate", { expression: "window", objectGroup });
  const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId! });
  await cdp.send("Runtime.releaseObjectGroup", { objectGroup });
  return listeners.filter((l) => l.type === "message").length;
}

/** Live WebAssembly.Memory objects (v86 holds a fixed number per machine). */
async function liveWasmMemories(cdp: CDPSession) {
  const objectGroup = "soak-wasm";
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
}

/**
 * A stand-in for infinitemac.org: a page that says it booted, the way the real embed does. 100 real boots would
 * load someone else's free service for nothing; what this test checks is our side of the frame.
 */
async function fakeInfiniteMac(page: Page) {
  const html = `<!doctype html><title>fake embed</title><body style="background:#888">
<script>parent.postMessage({ type: "emulator_loaded" }, "*");</script>`;
  await page.route("https://infinitemac.org/**", (route) =>
    route.request().resourceType() === "document"
      ? route.fulfill({
          status: 200,
          contentType: "text/html",
          body: html,
          headers: {
            "Cross-Origin-Embedder-Policy": "require-corp",
            "Cross-Origin-Resource-Policy": "cross-origin",
            "Cross-Origin-Opener-Policy": "same-origin",
          },
        })
      : route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": "*" } }),
  );
}

test("100 Mac and NeXT switches leave no frames or message listeners behind", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "uses the Chrome DevTools Protocol");
  test.setTimeout(600_000);
  await fakeInfiniteMac(page);
  const cdp = await page.context().newCDPSession(page);
  const macs = [
    /System 1\b/,
    /System 7\.5\.3/,
    /Mac OS 8\.1/,
    /Mac OS 9\.2\.2/,
    /NeXTSTEP 3\.3/,
    /Mac OS X 10\.4/,
  ];

  await page.goto("/?system=system-1");
  const baseListeners = await windowMessageListeners(cdp);
  let heapBefore = 0;

  for (let i = 0; i < SWITCHES; i++) {
    await page.getByRole("option", { name: macs[i % macs.length] }).click();
    await page.getByRole("button", { name: /Power on|Resume/ }).click();
    await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 15_000 });
    // Only ever one frame, and one extra message listener, while a Mac runs.
    await expect(page.locator("iframe.machine-frame")).toHaveCount(1);
    expect(await windowMessageListeners(cdp)).toBeLessThanOrEqual(baseListeners + 1);
    await page.getByRole("button", { name: "Power off" }).click();
    await expect(page.locator("iframe.machine-frame")).toHaveCount(0);
    if (i === 0) heapBefore = await jsHeapMb(cdp);
  }

  await expect.poll(() => windowMessageListeners(cdp)).toBe(baseListeners);
  const heapAfter = await jsHeapMb(cdp);
  console.log(
    `JS heap: ${heapBefore.toFixed(1)} MB after 1 Mac boot, ${heapAfter.toFixed(1)} MB after ${SWITCHES}`,
  );
  expect(heapAfter - heapBefore).toBeLessThan(3);
});

test("100 PC switches leave no emulator behind", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "uses the Chrome DevTools Protocol");
  test.setTimeout(1_200_000);
  const cdp = await page.context().newCDPSession(page);
  let perMachine: number | undefined;

  const bootAndLeave = async (option: RegExp) => {
    await page.getByRole("option", { name: option }).click();
    await page.getByRole("button", { name: /Power on|Resume/ }).click();
    await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 30_000 });
    perMachine ??= await liveWasmMemories(cdp);
    await expect.poll(() => liveWasmMemories(cdp), { timeout: 15_000 }).toBeLessThanOrEqual(perMachine);
    await page.getByRole("button", { name: "Power off" }).click();
    await expect(page.locator(".v86-screen")).toHaveCount(0);
  };

  await page.goto("/?system=freedos");
  await bootAndLeave(/FreeDOS/);
  // A PC holds emulator memory while it runs; otherwise the final "0 left" check proves nothing.
  expect(perMachine).toBeGreaterThan(0);
  const heapBefore = await jsHeapMb(cdp);
  for (let i = 1; i < SWITCHES; i++) await bootAndLeave(i % 2 ? /KolibriOS/ : /FreeDOS/);

  await expect.poll(() => liveWasmMemories(cdp), { timeout: 15_000 }).toBe(0);
  const heapAfter = await jsHeapMb(cdp);
  console.log(
    `JS heap: ${heapBefore.toFixed(1)} MB after 1 PC boot, ${heapAfter.toFixed(1)} MB after ${SWITCHES}`,
  );
  expect(heapAfter - heapBefore).toBeLessThan(3);
});
