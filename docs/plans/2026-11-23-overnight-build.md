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
- **Saved states**: PCs save on power off / switch and resume next time (fingerprinted to disk, memory and v86
  version); Restart cold-boots; Start fresh discards.
- **Memory leak fixed**: v86's AudioWorkletNode kept every switched-off machine alive (44-145 MB each); fixed in
  the adapter and guarded by tests/smoke/memory.spec.ts.
- **Cross-browser**: smoke flow passes in Chromium, Firefox and WebKit (`ALL_BROWSERS=1`), Mac embed too
  (`EMBED=1`). Storage is probed by trying a write, so private sessions are told the truth.
- **Polish**: three things to try per system (panel + "Things to try" dropdown while running); synthesised CRT
  sound on power-on and switch, with a Sound on/off toggle; a message when a guest shuts itself down or errors
  after boot; the panel scrolls instead of clipping on short screens; arrows resume saved PCs.
- Tests: 48 unit tests; smoke tests run in Chromium, Firefox and WebKit in CI (plus the leak test in Chromium);
  `EMBED=1` boots a real Mac in all three; `make verify-clean` passes; screenshots in docs/screenshots/.

## Not done / next steps

1. **Owner decisions**: confirm D1-D5 (docs/RESEARCH.md, end), the name (D5), and the takedown contact.
2. **Courtesy note to Infinite Mac's maintainer** before any public launch (docs/LEGAL.md).
3. **Report the AudioWorklet leak upstream to v86** (needs the owner's OK to post): v86's
   `SpeakerAdapter.destroy()` should clear `dac.node_processor.port.onmessage` and disconnect the node.
4. **Real Safari** on a Mac (WebKit in Playwright passes, but it is not Safari).
5. **M6 hosting**: Cloudflare Pages project, `public/_headers` already sets COOP/COEP; `make images` must run in
   the deploy build, or the free images go to R2.
6. **Per-system readme / three things to try** (HANDBOOK 7.3) on each panel.
7. Launcher bundle is ~250 KB raw / ~79 KB gzip; the handbook budget says "under 200 KB" without saying which.
8. Deploy: steps are in README ("Deploy"); nothing is published yet (owner's call).

## Gotchas found

- Infinite Mac embed: never pass `screenSize` (switches off embed mode, draws a bezel); it only starts after a
  trusted click (scripted `.click()` hangs).
- Grid layout: `minmax(0, 1fr)` columns, and explicit grid rows because a `display:none` item drops out of
  auto-placement.
- Overflowing grid items are pinned to the top ("safe" alignment); the fit layer is absolutely centred instead.
- TypeScript 7 breaks typescript-eslint (pinned 6.0). Playwright pinned 1.59.1 for the cached Chromium 1217, and
  the CI smoke job runs on ubuntu-24.04 because 1.59 has no Ubuntu 26.04 build.
- macOS is case-insensitive: `Timeline.tsx` and `timeline.ts` collide (logic lives in timeline-layout.ts).
- Leak hunting: `Runtime.queryObjects` results are pinned by DevTools unless you pass an `objectGroup` and
  release it; otherwise the probe reports its own leak.
- The built-in browser pane, when hidden, throttles timers and animations; screenshots can catch the CRT
  animation mid-way.
