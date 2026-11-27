# Web testing (from `scaffold.sh --web`)

- Install once: `pnpm add -D @playwright/test @axe-core/playwright` then `pnpm exec playwright install chromium`
  (match the Playwright version to the browsers already cached if you're offline).
- `make smoke` builds + serves the production app (playwright.config.ts) and runs tests/smoke/.
  It fails on console errors, page errors, failed requests, 4xx/5xx, serious axe issues and 390px overflow.
- `make screenshots` writes docs/screenshots/*.png (390px and 1440px). Not part of smoke.
- Test a deployed app: `BASE_URL=https://... make smoke` (no local server is started).
- Edit the webServer command in playwright.config.ts for your stack (Vite preview vs `next start`).
- Don't add `playwright-core` directly; `@playwright/test` brings it (unused dependencies get flagged).
- Containers meant to scroll sideways (carousels, chip rows, tab strips) need `data-allow-overflow`
  AND a visible cue that they scroll (edge-fade mask or a partly visible next item).
- Pin Playwright to the browsers you have: `ls ~/Library/Caches/ms-playwright` (preflight prints it), then
  `pnpm add -D @playwright/test@<exact>` and add a pnpm override so @axe-core/playwright can't pull a
  second playwright-core: `"pnpm": {"overrides": {"playwright-core": "<same exact>"}}`.
- Sandboxed preview iframes without scripts: use `watchProblems(page, [/Blocked script execution/])` and
  `expectNoSeriousA11y(page, label, { frames: false })`, and axe-check the framed pages on their own.
