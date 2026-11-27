# Contributing to TestOS

Thanks for helping. Bug reports, new free systems, fixes and docs are all welcome.

## Ground rules (these are non-negotiable)

1. **No Apple or Microsoft software, ever.** No ROMs, no disk images, no links to them, no instructions for
   getting them other than "from media you own". This includes issues and comments. See
   [docs/LEGAL.md](docs/LEGAL.md).
2. **No disk images or ROMs in git**, even free ones. Free systems are downloaded by `make images` and checked
   against a pinned SHA-256.
3. **No Apple or Microsoft trademarks or logos in TestOS's own branding.** Systems are named on their cards,
   and that's all.
4. **Keep the `retroos` internal identifiers** (service-worker cache names, `retroos:boot:*` marks, the
   `retro-os:sound` storage key). Renaming them would wipe returning visitors' offline caches and settings.

## Setup

You need [pnpm](https://pnpm.io) 9 and, for the browser tests, the Playwright browsers. Node is pinned in
`.npmrc` and fetched by pnpm, so run tools through `pnpm exec`, not a global `node`.

```bash
pnpm install
make images                                  # FreeDOS + KolibriOS (needed by make smoke)
pnpm exec playwright install chromium        # once, for make smoke
make dev                                     # http://localhost:5173 (Mac and NeXT; VITE_PCS=1 make dev for PCs)
```

`bash scripts/preflight.sh` checks your Node, pnpm and Python versions if something looks off.

## Before you open a pull request

```bash
make check     # lint, typecheck, unit tests with an 85% coverage floor
make smoke     # build + Playwright browser tests (boots FreeDOS for real)
make budgets   # gzip size budgets
```

- Branch from `main`; one topic per PR; [Conventional Commit](https://www.conventionalcommits.org) prefixes
  (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- New behaviour comes with a test: pure logic as a Vitest unit test next to the file (`src/**/*.test.ts`),
  anything a visitor sees as a Playwright test in `tests/smoke/`.
- Failure paths matter as much as the happy path: an error should end in a clear message the visitor can
  recover from.
- Anything that runs a machine goes behind the `Machine` interface (`src/machines/types.ts`).
- Size budgets fail CI. If your change needs more, say why in the PR.
- If you hold the pointer inside a running PC in a test, hold Esc to release it before using the control bar.

## Good places to start

- **Add a free system**: see [docs/ADDING_A_SYSTEM.md](docs/ADDING_A_SYSTEM.md).
- Issues labelled [`good first issue`](https://github.com/javocruz/retro-os/labels/good%20first%20issue).
- The roadmap: [docs/plans/2026-11-23-retroos-roadmap.md](docs/plans/2026-11-23-retroos-roadmap.md).
- Firefox and WebKit quirks: run `ALL_BROWSERS=1 pnpm exec playwright test tests/smoke`.

## Where things are

| Path                  | What                                                          |
| --------------------- | ------------------------------------------------------------- |
| `src/systems.ts`      | The roster: one entry per system                              |
| `src/machines/`       | `Machine` interface and the v86 / Infinite Mac adapters       |
| `src/launcher/`       | The React launcher: timeline, panel, machine view, dialogs    |
| `src/storage/`        | OPFS disk images and saved states, quota, metadata migrations |
| `security-headers.ts` | Every header the site sends (CSP, COOP/COEP, caching)         |
| `tests/smoke/`        | Playwright browser tests                                      |
| `docs/`               | Research, legal notes, third-party list, plans                |

## AI agents

The repo carries the instructions its coding agents follow (`AGENTS.md`, `.claude/`, `docs/agent/`). You don't
need them to contribute, but if you use an agent, point it at `AGENTS.md`.

## Conduct and security

Everyone here follows the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems go through
[SECURITY.md](SECURITY.md), not public issues.

By contributing, you agree your contributions are licensed under the [MIT licence](LICENSE).
