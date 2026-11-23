# Overnight build (2026-11-23)

## Goal

Get from an empty folder to a working launcher that boots real systems, while the owner sleeps. Decisions taken
as working assumptions (owner to confirm): handbook recommendations for D1-D4, Infinite Mac embed for Apple
systems, v86 for PCs, Windows bring-your-own, private GitHub repo javocruz/retro-os.

## Done

- M0: scaffold, Node 22 pin, Vite + React + TS, ESLint, Prettier, Vitest, Playwright smoke, CI (green).
- M1: research in docs/RESEARCH.md (every "(verify)" answered), docs/LEGAL.md, docs/THIRD_PARTY.md, draft
  docs/SPEC.md.
- `Machine` interface (src/machines/types.ts), roster (src/systems.ts), Infinite Mac embed adapter, v86
  adapter. Verified booting in the app: FreeDOS, KolibriOS, System 1.0, 7.5.3, 8.1, 9.2.2, NeXTSTEP 3.3,
  Tiger (boot screen).

## In progress

- Bring-your-own image store (OPFS) for Windows.
- Timeline launcher, power-on, switch animation, overlay bar (M4).

## Next steps

1. OPFS store: save the picked file, list, remove; `File` handed straight to v86.
2. Launcher UI: timeline with two rails, keyboard navigation, cards, Power on button.
3. Machine stage: fit-to-box scaling, overlay bar (prev/next, restart, full screen, release input), CRT
   switch animation, reduced-motion fallback.
4. About/credits and legal panels.
5. Smoke tests for the launcher (no emulator boot in CI: the embed needs the network).

## Gotchas found

- Infinite Mac embed: never pass `screenSize`; it only starts after a trusted click.
- TypeScript 7 breaks typescript-eslint; pinned 6.0.
- Playwright pinned to 1.59.1 for the cached Chromium 1217.
- The built-in browser pane was hidden, which throttles timers; measure with trusted clicks.
