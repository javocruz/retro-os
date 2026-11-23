# Overnight build (2026-11-23)

## Goal

Get from an empty folder to a working launcher that boots real systems, while the owner sleeps. Decisions taken
as working assumptions (owner to confirm): handbook recommendations for D1-D4, Infinite Mac embed for Apple
systems, v86 for PCs, Windows bring-your-own, private GitHub repo javocruz/retro-os (pushed to `main`).

## Done (all on main, CI green: check + smoke)

- **M0** scaffold: Node 22 pinned in `.npmrc`, Vite 8 + React 19 + TS 6, ESLint, Prettier, Vitest, Playwright,
  GitHub Actions (`check` job, and `smoke` job that boots FreeDOS for real).
- **M1** research: docs/RESEARCH.md (every handbook "(verify)" answered, boot timings, D1-D5 recommendations),
  docs/LEGAL.md, docs/THIRD_PARTY.md, draft docs/SPEC.md.
- **Machines**: `Machine` interface (src/machines/types.ts), roster of 12 systems (src/systems.ts), Infinite Mac
  embed adapter, v86 adapter. Booted by hand in the app: FreeDOS, KolibriOS, System 1.0, 7.5.3, 8.1, 9.2.2,
  NeXTSTEP 3.3, Tiger (boot screen).
- **Bring your own disk**: OPFS image store (src/storage/image-store.ts), sanity checks, survives reload, forget.
- **Launcher (most of M4)**: timeline with two rails and keyboard navigation (roving tabindex), system panel with
  Power on, stage with prev/next, restart, full screen, release input, power off; fit-to-screen scaling; CRT
  power-on/off animation (off under reduced motion); About and Legal dialogs; deep links select but never boot;
  phone note.
- Tests: 36 unit tests, 3 smoke tests (+1 network test with `EMBED=1`), screenshots in docs/screenshots/.

## Not done / next steps

1. **Owner decisions**: confirm D1-D5 (docs/RESEARCH.md, end), the name (D5), and the takedown contact.
2. **Courtesy note to Infinite Mac's maintainer** before any public launch (docs/LEGAL.md).
3. **v86 saved states** (HANDBOOK 6.4): save on power off to OPFS, resume next time. `saveState()` already exists
   on the adapter; needs a state store and a "cold boot" button.
4. **Firefox and Safari** checks (only Chromium tested). Safari lacks `createWritable` on older versions:
   `canPersistImages()` falls back to session-only, but untested.
5. **M6 hosting**: Cloudflare Pages project, `public/_headers` already sets COOP/COEP; `make images` must run in
   the deploy build, or the free images go to R2.
6. **Per-system readme / three things to try** (HANDBOOK 7.3) on each panel.
7. Launcher bundle is 249 KB raw / 78 KB gzip; the handbook budget says "under 200 KB" without saying which.

## Gotchas found

- Infinite Mac embed: never pass `screenSize` (switches off embed mode, draws a bezel); it only starts after a
  trusted click (scripted `.click()` hangs).
- Grid layout: `minmax(0, 1fr)` columns, and explicit grid rows because a `display:none` item drops out of
  auto-placement.
- Overflowing grid items are pinned to the top ("safe" alignment); the fit layer is absolutely centred instead.
- TypeScript 7 breaks typescript-eslint (pinned 6.0). Playwright pinned 1.59.1 for the cached Chromium 1217, and
  the CI smoke job runs on ubuntu-24.04 because 1.59 has no Ubuntu 26.04 build.
- macOS is case-insensitive: `Timeline.tsx` and `timeline.ts` collide (logic lives in timeline-layout.ts).
- The built-in browser pane, when hidden, throttles timers and animations; screenshots can catch the CRT
  animation mid-way.
