import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { isolationHeaders, pagesHeadersFile, securityHeaders } from "./security-headers.ts";

/**
 * Writes dist/_headers for Cloudflare Pages from the same definitions the preview server uses, and stamps the
 * service worker with this build's id.
 */
function pagesHeaders(): Plugin {
  let outDir = "dist";
  return {
    name: "retroos-pages-headers",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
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
  test: { include: ["src/**/*.test.ts", "*.test.ts"], environment: "node", passWithNoTests: true },
});
