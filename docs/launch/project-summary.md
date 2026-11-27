# TestOS: project summary for the portfolio

Hand this file to the website agent. It has everything needed for an open-source project entry. Numbers are as
of 2026-11-28 (commit on `feat/stress-test`); re-run `make check`, `make budgets` and `make smoke` to refresh them.

## One line

TestOS boots the real Mac and NeXT operating systems of 1984 to 2005 in the browser: pick a year on a
timeline and the original system starts up, running in WebAssembly emulators.

## What it does

- A timeline launcher with six systems: System 1, System 7.5.3, Mac OS 8.1, Mac OS 9.2.2, NeXTSTEP 3.3 and
  Mac OS X 10.4. Nothing is redrawn or imitated; it's the original code.
- Switch eras without reloading: the running machine is torn down and the next one powers on.
- Built for the legal line: the Macs run through Infinite Mac's public embed, so the site hosts no Apple
  software. The public site ships only its own launcher code.
- Under a flag, a second engine (v86) runs PCs: free FreeDOS and KolibriOS, and Windows from a disk image the
  visitor supplies, which never leaves their browser. Saved machines live in the browser's private file system
  (OPFS).

## My role

Sole developer: product idea, architecture, launcher UI and its original retro theme, emulator integration,
testing, security hardening and the open-source release.

## Stack

React 19, TypeScript 6, Vite 8, WebAssembly emulators (v86; Infinite Mac's embed for Macs), Origin Private
File System, service worker, Vitest, Playwright (Chromium, Firefox, WebKit), Docker + nginx for self-hosting,
GitHub Actions.

## Engineering highlights

- **One `Machine` interface, two very different engines**: an in-page x86 emulator and a cross-origin iframe,
  swapped by the launcher without a reload.
- **Small and fast**: the launcher's first load is 86 KB of JavaScript (gzip) against a 90 KB budget enforced
  in CI; emulator code loads only on demand.
- **Leak-tested**: nightly soak tests switch systems 100 times and fail if anything is left behind. Mac
  switches (against a stubbed embed) leave no frames or message listeners; PC switches (test build) leave no
  emulator memory. Measured JS heap growth was about 1 MB per 100 switches.
- **Tested in three browser engines**: about 200 unit tests at ~92% line coverage, 40+ Playwright browser tests,
  a keyboard-only test with axe accessibility checks, and pixel-compared screenshots.
- **Secure by default**: cross-origin isolation (needed for threaded WebAssembly), a strict Content Security
  Policy, a sandboxed Mac frame, pinned CI actions and a dependency audit in CI.
- **Fails gracefully**: offline, Infinite Mac down, storage full, a frozen guest or a corrupt save each get a
  clear message and a way out.
- **Open source**: MIT licence, contributor guide, self-hosting guide with a Docker image.

## Links

- Live site: (add once deployed)
- Source: https://github.com/javocruz/retro-os

## Screenshots

- `docs/screenshots/readme-launcher.png` (launcher, 1440 px wide)
- `docs/screenshots/launcher-390.png` (phone)
