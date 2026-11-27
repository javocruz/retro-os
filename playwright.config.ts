import { defineConfig, devices } from "@playwright/test";

// Smoke runs against the PRODUCTION build (so it also proves the build works).
// BASE_URL=<live url> skips the local server and tests a deployed app instead.
const PORT = Number(process.env.SMOKE_PORT ?? 4173);
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests",
  testMatch: ["smoke/**/*.spec.ts", "screenshots/**/*.spec.ts", "visual/**/*.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  use: { baseURL: BASE_URL, acceptDownloads: true, trace: "retain-on-failure" },
  // ALL_BROWSERS=1 adds Firefox and WebKit (Safari's engine); CI runs Chromium only.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    ...(process.env.ALL_BROWSERS
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"] } },
          { name: "webkit", use: { ...devices["Desktop Safari"] } },
        ]
      : []),
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // Edit for your stack: Vite `pnpm build && pnpm preview --port`, Next `pnpm build && pnpm start -p`.
        // VITE_TEST_HOOKS=1 enables the crash switches the error-boundary tests use (src/launcher/debug.ts).
        command: `VITE_TEST_HOOKS=1 pnpm build && pnpm preview --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
