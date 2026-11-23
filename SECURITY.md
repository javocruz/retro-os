# Security

## Reporting a problem

Please email javiercruzvill123@gmail.com with what you found and how to reproduce it. Please don't open a public
issue for security problems. You'll get a reply within a week.

## What RetroOS does to stay safe

- **Strict Content Security Policy** (security-headers.ts): only our own scripts run; no inline scripts, no
  JavaScript `eval`; the only third-party frame allowed is infinitemac.org, and RetroOS can't itself be framed.
- **The Mac frame is sandboxed**: it can't navigate our page or submit forms; we accept messages from it only
  when both the origin and the sending window match.
- **Visitors' files stay in their browser**: bring-your-own disk images and saved machines live in the browser's
  private storage (OPFS) and are never uploaded.
- **Supply chain**: a lockfile with `--frozen-lockfile` installs, no dependency may run install scripts
  (`pnpm.onlyBuiltDependencies: []`), `pnpm audit` in CI, GitHub Actions pinned to commit SHAs, read-only CI
  permissions, Dependabot updates, and downloaded test images checked against pinned SHA-256 hashes.
