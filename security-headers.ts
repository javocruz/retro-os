/**
 * Every security header TestOS sends, in one place. vite.config.ts serves them from the preview server (which
 * the browser tests run against) and writes them to dist/_headers for Cloudflare Pages, so tests exercise the
 * same security headers production sends. The Cache-Control rules below are production-only (the preview
 * server doesn't send them); they are checked as text in security-headers.test.ts.
 */

export const INFINITE_MAC = "https://infinitemac.org";

/** Cross-origin isolation: SharedArrayBuffer for threaded emulators (HANDBOOK 6.5). */
export const isolationHeaders: Record<string, string> = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

/**
 * Content Security Policy. What each exception is for:
 * - script-src 'wasm-unsafe-eval': compiling the emulators' WebAssembly (not JavaScript eval).
 * - script-src / worker-src blob: v86 starts its helper workers and audio worklet from blob: URLs it builds
 *   from its own code.
 * - frame-src Infinite Mac: the Mac and NeXT machines.
 * - connect-src Infinite Mac: a no-cors probe at boot that tells "unreachable" from "slow" (we read nothing back).
 * - img-src data: blob:, media-src blob: screenshots and boot videos made in the page.
 * Nothing allows inline scripts or JavaScript eval.
 */
export const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self' ${INFINITE_MAC}`,
  `frame-src ${INFINITE_MAC}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/** Browser features: everything we don't use is off; the Mac iframe may go full screen and play sound. */
export const permissionsPolicy = [
  "camera=()",
  "microphone=()",
  "geolocation=()",
  "payment=()",
  "usb=()",
  `fullscreen=(self "${INFINITE_MAC}")`,
  `autoplay=(self "${INFINITE_MAC}")`,
  `cross-origin-isolated=(self "${INFINITE_MAC}")`,
].join(", ");

export const securityHeaders: Record<string, string> = {
  ...isolationHeaders,
  "Cross-Origin-Resource-Policy": "same-origin",
  "Content-Security-Policy": csp,
  "Permissions-Policy": permissionsPolicy,
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
};

/**
 * Caching (roadmap 9.1). Hashed assets never change, so browsers and the CDN may keep them for a year.
 * Emulator files and free images keep fixed names, so they get a week plus background revalidation. The page
 * and the service worker must always be revalidated, or a release would never reach returning visitors.
 */
export const cacheRules: Record<string, string> = {
  "/assets/*": "public, max-age=31536000, immutable",
  "/emulators/*": "public, max-age=604800, stale-while-revalidate=86400",
  "/free-images/*": "public, max-age=604800, stale-while-revalidate=86400",
  "/sw.js": "no-cache",
  "/": "no-cache",
  "/index.html": "no-cache",
};

/** Cloudflare Pages `_headers` file: the security headers on every path, plus a caching rule per path. */
export function pagesHeadersFile(headers: Record<string, string> = securityHeaders): string {
  const lines = Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`);
  const cache = Object.entries(cacheRules).flatMap(([path, value]) => [path, `  Cache-Control: ${value}`]);
  return ["/*", ...lines, ...cache, ""].join("\n");
}
