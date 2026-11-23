import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Collect console errors, page errors, failed requests and 4xx/5xx responses. Call assertClean() at the end. */
export function watchProblems(page: Page, ignore: RegExp[] = []) {
  const problems: string[] = [];
  // `ignore`: known, harmless noise only (e.g. /Blocked script execution/ from a sandboxed preview iframe).
  page.on(
    "console",
    (m) =>
      m.type() === "error" && !ignore.some((r) => r.test(m.text())) && problems.push(`console: ${m.text()}`),
  );
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => {
    // Revoked blob: URLs and aborted downloads are normal browser behaviour, not app failures.
    if (r.url().startsWith("blob:") || r.failure()?.errorText === "net::ERR_ABORTED") return;
    problems.push(`requestfailed: ${r.url()} ${r.failure()?.errorText ?? ""}`);
  });
  page.on("response", (r) => r.status() >= 400 && problems.push(`http ${r.status()}: ${r.url()}`));
  // Content Security Policy violations, in every browser (only Chromium also logs them to the console).
  void page.addInitScript(() => {
    const w = window as unknown as { __cspViolations: string[] };
    w.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (e) =>
      w.__cspViolations.push(
        `${e.violatedDirective} blocked ${e.blockedURI || "inline"} (${e.sourceFile}:${e.lineNumber})`,
      ),
    );
  });
  const cspViolations = async () =>
    page.isClosed()
      ? []
      : await page.evaluate(
          () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
        );
  return {
    problems,
    assertClean: async () => {
      const csp = await cspViolations().catch(() => [] as string[]);
      const all = [...problems, ...csp.map((v) => `csp: ${v}`)];
      expect(all, all.join("\n")).toEqual([]);
    },
  };
}

/** Fails on serious/critical axe violations. Run on every main screen and open dialog. */
export async function expectNoSeriousA11y(page: Page, label: string, opts: { frames?: boolean } = {}) {
  // frames: false skips iframes axe can't inject into (sandboxed without scripts); check those pages separately.
  let builder = new AxeBuilder({ page });
  if (opts.frames === false) builder = builder.exclude("iframe");
  const results = await builder.analyze();
  const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(
    bad.map((v) => `${label}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
  ).toEqual([]);
}

/**
 * Fails if the page scrolls sideways OR any visible element sticks out past the viewport, and if
 * html/body hide horizontal overflow (which would mask real overflow). 390px floor in the rubric.
 */
export async function expectNoHorizontalScroll(page: Page) {
  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const hidden = ["html", "body"].filter((s) => {
      const el = document.querySelector(s);
      return el && getComputedStyle(el).overflowX === "hidden";
    });
    const offenders: string[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      if (el.closest("[data-allow-overflow]")) continue; // carousels etc. that scroll on purpose
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || s.visibility === "hidden" || s.display === "none") continue;
      if (r.right > vw + 1 || r.left < -1)
        offenders.push(`${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}`);
    }
    return { scroll: document.documentElement.scrollWidth - vw, hidden, offenders: offenders.slice(0, 5) };
  });
  expect(report.scroll, "page scrolls sideways").toBeLessThanOrEqual(0);
  expect(report.hidden, "overflow-x: hidden on html/body masks overflow").toEqual([]);
  expect(
    report.offenders,
    "elements extend past the viewport (mark intended ones data-allow-overflow)",
  ).toEqual([]);
}
