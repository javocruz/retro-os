import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Cross-origin isolation: threaded WebAssembly emulators need SharedArrayBuffer, which browsers only
// expose when the page is served with these two headers (HANDBOOK 6.5). Production hosting sets the
// same headers in public/_headers.
const isolation = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react()],
  server: { headers: isolation },
  preview: { headers: isolation },
  test: { include: ["src/**/*.test.ts"], environment: "node", passWithNoTests: true },
});
