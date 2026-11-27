import { createHash } from "node:crypto";
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { isolationHeaders, pagesHeadersFile, securityHeaders } from "./security-headers.ts";

/**
 * Writes dist/_headers for Cloudflare Pages from the same definitions the preview server uses, stamps the
 * service worker with this build's id, and leaves the PC files (v86 BIOS, free disk images) out of builds
 * without PCs, so the public site hosts no PC software (src/systems.ts `PCS_ENABLED`).
 */
function pagesHeaders(): Plugin {
  let outDir = "dist";
  let pcs = false;
  return {
    name: "retroos-pages-headers",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      // Same rule as PCS_ENABLED in src/systems.ts; config.env holds the VITE_* values this build sees.
      pcs = config.env.VITE_PCS === "1" || config.env.VITE_TEST_HOOKS === "1" || config.mode === "test";
    },
    closeBundle() {
      if (!pcs) {
        for (const dir of ["emulators", "free-images"])
          rmSync(resolve(outDir, dir), { recursive: true, force: true });
      }
      writeFileSync(resolve(outDir, "_headers"), pagesHeadersFile());
      // Give the service worker this build's id, so a release replaces the old app cache (public/sw.js).
      const sw = resolve(outDir, "sw.js");
      const id = createHash("sha256")
        .update(readdirSync(resolve(outDir, "assets")).sort().join("\n"))
        .digest("hex");
      writeFileSync(sw, readFileSync(sw, "utf8").replaceAll("__BUILD_ID__", id.slice(0, 16)));
    },
  };
}

export default defineConfig({
  plugins: [react(), pagesHeaders()],
  // The dev server only gets isolation: its hot-reload client needs inline scripts that the CSP forbids.
  // The preview server (production build, used by the browser tests) gets every production header.
  server: { headers: isolationHeaders },
  preview: { headers: securityHeaders },
  test: {
    include: ["src/**/*.test.ts", "*.test.ts"],
    environment: "node",
    passWithNoTests: true,
    // Coverage floor (roadmap 11.4): code with no UI. React components, the emulator wiring in v86.ts and the
    // lazy loader in machines/index.ts need a browser and are covered by the Playwright smoke tests instead.
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.test-helper.ts",
        "src/machines/v86.ts",
        "src/machines/index.ts",
        "src/machines/types.ts",
      ],
      // Per-file detail: pnpm exec vitest run --coverage --coverage.reporter=text
      reporter: ["text-summary"],
      thresholds: { lines: 85 },
    },
  },
});
