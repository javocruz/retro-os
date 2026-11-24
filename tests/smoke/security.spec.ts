// The security headers from security-headers.ts, as the browser actually receives them from the preview server.
import { expect, test } from "@playwright/test";
import { csp } from "../../security-headers";
import { watchProblems } from "./helpers";

test("pages are served with the security headers", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toBe(csp);
  expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
  expect(headers["cross-origin-embedder-policy"]).toBe("require-corp");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
});

test("the policy really blocks injected inline script, and the watcher reports it", async ({ page }) => {
  const { problems } = watchProblems(page);
  await page.goto("/");
  const ran = await page.evaluate(() => {
    const w = window as unknown as { __injected?: boolean };
    const s = document.createElement("script");
    s.textContent = "window.__injected = true";
    document.body.append(s);
    return w.__injected === true;
  });
  expect(ran).toBe(false);
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __cspViolations: string[] }).__cspViolations.length),
    )
    .toBeGreaterThan(0);
  void problems; // the console error is expected here; this test only checks that blocking works
});

test("the Infinite Mac frame is sandboxed", async ({ page }) => {
  test.skip(!process.env.EMBED, "needs infinitemac.org; run with EMBED=1");
  const { assertClean } = watchProblems(page);
  await page.goto("/?system=system-1");
  await page.getByRole("button", { name: "Power on" }).click();
  await expect(page.locator(".machine")).toHaveAttribute("data-status", "running", { timeout: 60_000 });
  const sandbox = await page.locator("iframe").getAttribute("sandbox");
  expect(sandbox?.split(" ").sort()).toEqual(
    ["allow-downloads", "allow-pointer-lock", "allow-popups", "allow-same-origin", "allow-scripts"].sort(),
  );
  await assertClean();
});
