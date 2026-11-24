import { describe, expect, it } from "vitest";
import { csp, pagesHeadersFile, permissionsPolicy, securityHeaders } from "./security-headers";

const directive = (name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `));

describe("Content Security Policy", () => {
  it("never allows inline scripts or JavaScript eval", () => {
    const scriptSrc = directive("script-src")!;
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
    expect(scriptSrc).toContain("'wasm-unsafe-eval'");
    expect(directive("style-src")).toBe("style-src 'self'");
  });

  it("only frames Infinite Mac and can't itself be framed", () => {
    expect(directive("frame-src")).toBe("frame-src https://infinitemac.org");
    expect(directive("frame-ancestors")).toBe("frame-ancestors 'none'");
    expect(directive("object-src")).toBe("object-src 'none'");
    expect(directive("base-uri")).toBe("base-uri 'none'");
  });

  it("lets the page probe Infinite Mac and nothing else", () => {
    expect(directive("connect-src")).toBe("connect-src 'self' https://infinitemac.org");
  });

  it("has no wildcard sources", () => {
    expect(csp).not.toMatch(/(^|\s)\*(\s|;|$)/);
    expect(csp).not.toMatch(/https?:(\s|;|$)/);
  });
});

describe("headers", () => {
  it("keeps cross-origin isolation for the emulators", () => {
    expect(securityHeaders["Cross-Origin-Opener-Policy"]).toBe("same-origin");
    expect(securityHeaders["Cross-Origin-Embedder-Policy"]).toBe("require-corp");
  });

  it("turns off features we don't use", () => {
    for (const f of ["camera=()", "microphone=()", "geolocation=()", "payment=()", "usb=()"]) {
      expect(permissionsPolicy).toContain(f);
    }
  });

  it("writes a Cloudflare Pages _headers file covering every path", () => {
    const file = pagesHeadersFile();
    expect(file.startsWith("/*\n")).toBe(true);
    for (const name of Object.keys(securityHeaders)) expect(file).toContain(`  ${name}: `);
  });
});

describe("caching rules", () => {
  it("makes hashed assets immutable and keeps the page and service worker fresh", () => {
    const file = pagesHeadersFile();
    expect(file).toContain("/assets/*\n  Cache-Control: public, max-age=31536000, immutable");
    expect(file).toContain("/sw.js\n  Cache-Control: no-cache");
    expect(file).toContain("/index.html\n  Cache-Control: no-cache");
  });
});
