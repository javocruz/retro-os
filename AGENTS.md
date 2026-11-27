# Project

TestOS: a browser launcher that boots the real pre-2010 operating systems (classic Mac OS, Windows 9x, NeXTSTEP)
inside WebAssembly emulators, and lets people move between eras. HANDBOOK.md is the full brief; read the section
you need before working on an area.

# Commands

- `make dev` starts the Vite dev server (http://localhost:5173). Check it isn't already running first.
- `make test` runs the Vitest unit tests (`src/**/*.test.ts`).
- `make check` runs lint + typecheck + tests. Run it before saying you're done.
- `make fmt` formats with Prettier; runs after edits.
- `make images` downloads the free test systems (FreeDOS, KolibriOS) into public/free-images/ and checks hashes.
- `ALL_BROWSERS=1 pnpm exec playwright test tests/smoke` also runs Firefox and WebKit; add `EMBED=1` to boot a
  Mac through infinitemac.org.
- `make soak` runs the 100-switch soak tests (tests/smoke/soak.spec.ts, `SOAK=1`); Macs use a faked embed.
- `make budgets` builds and checks gzip size budgets (scripts/check-budgets.mjs); CI runs it too.
- `make smoke` builds, serves on :4173 and runs the Playwright smoke tests (tests/smoke).
- `make visual` / `make visual-update` run the screenshot tests (tests/visual) in Docker; baselines are
  Linux-only, so never update them on macOS.
- `bash scripts/preflight.sh` checks Node/pnpm/Python versions and stray files above this folder.

# Gotchas

- Node is pinned per project in `.npmrc` (`use-node-version`); run tools through `pnpm exec`, not a global `node`.
- TypeScript stays on 6.0.x until typescript-eslint supports 7.
- Playwright is pinned to 1.59.1 (with a pnpm override) to match the cached Chromium 1217.

# Decisions

- One Vite app at the repo root instead of `apps/web/` (HANDBOOK 6.6): there is only one app, and the
  Makefile and Playwright config expect a root package.json. Folder roles are unchanged (`src/launcher`,
  `src/machines`, `src/storage`, `src/systems.ts`).
- Never commit disk images or ROMs, and never download Apple ROMs or Apple/Microsoft disk images. Testing uses
  freely licensed systems (FreeDOS, small Linux builds) until the owner supplies their own images.
- No Apple/Microsoft trademarks or logos in our own launcher branding (HANDBOOK 5).
- The product is TestOS (renamed from RetroOS). Internal identifiers keep the `retroos` prefix on purpose:
  service-worker cache names, `retroos:boot:*` timing marks and the `retro-os:sound` storage key. Renaming them
  would orphan visitors' offline caches and settings.
- The public build shows Mac and NeXT only. PCs (v86: FreeDOS, KolibriOS, Windows) are filtered out in
  src/systems.ts unless `VITE_PCS=1`, `VITE_TEST_HOOKS=1` or the test mode is set; smoke and visual builds use
  `VITE_TEST_HOOKS=1`, so they still see PCs. Public builds also ship no PC files: vite.config.ts drops
  `emulators/` and `free-images/` from dist, and v86's chunk is tree-shaken out; `make budgets` checks both.
- Infinite Mac frames are never keyboard-focusable (tabindex -1, no Enter-to-capture): the embed swallows Tab
  and hides Esc, so a keyboard user would be trapped. Macs are entered by click.
- Every page is served cross-origin isolated (COOP/COEP in vite.config.ts and public/_headers).
- Macs and NeXT run through Infinite Mac's public embed (src/machines/infinite-mac.ts); PCs run on v86
  (src/machines/v86.ts). Both sit behind the `Machine` interface in src/machines/types.ts.
- Never pass `screenSize` to the Infinite Mac embed: it switches off embed mode and draws a bezel.
- Check storage with `opfsUsable()` (it tries a write), not by feature detection: private and ephemeral
  sessions expose OPFS but refuse every file.
- A click into a PC can lock the pointer; tests (and people) hold Esc before using the control bar.

# Deeper docs (read when relevant, don't preload)

- HANDBOOK.md: the full brief (goals, shortlist, legal, architecture, milestones)
- docs/SPEC.md: what v1 is and its definition of done
- docs/RESEARCH.md: answers to the handbook's "(verify)" items; read before touching an emulator
- docs/LEGAL.md: what may be hosted, and how
- docs/THIRD_PARTY.md: every emulator and bundled program, with licence and source
- docs/plans/: one plan per feature with status; update the active one as you go (roadmap: 2026-11-23-retroos-roadmap.md)
- docs/agent/quality.md: the quality bar; read before the spec and before "done"
- docs/agent/web-testing.md: Playwright smoke and screenshots
