import { defineConfig, devices } from "@playwright/test";

// Smoke runs against the PRODUCTION build (so it also proves the build works).
// BASE_URL=<live url> skips the local server and tests a deployed app instead.
const PORT = Number(process.env.SMOKE_PORT ?? 4173);
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests",
  testMatch: ["smoke/**/*.spec.ts", "screenshots/**/*.spec.ts"],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  timeout: 60_000,
  use: { baseURL: BASE_URL, acceptDownloads: true, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // Edit for your stack: Vite `pnpm build && pnpm preview --port`, Next `pnpm build && pnpm start -p`.
        command: `pnpm build && pnpm preview --port ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
