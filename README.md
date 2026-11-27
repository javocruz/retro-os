# TestOS

**Real Mac and NeXT operating systems from 1984 to 2005, booting in your browser.** Pick an era on a timeline and
the actual OS from that year starts up: classic Mac OS, NeXTSTEP and Mac OS X through
[Infinite Mac](https://infinitemac.org). Nothing is redrawn or imitated: it's the original code running in
WebAssembly emulators. PC support (FreeDOS, KolibriOS, bring-your-own Windows on
[v86](https://github.com/copy/v86)) is built and tested but not shown on the public site; see below.

[![CI](https://github.com/javocruz/retro-os/actions/workflows/ci.yml/badge.svg)](https://github.com/javocruz/retro-os/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![The TestOS launcher: Mac OS 8.1 selected on a timeline of Mac and NeXT systems from 1984 to 2005](docs/screenshots/readme-launcher.png)

## What you get

- **6 systems on the public timeline**: System 1, System 7.5.3, Mac OS 8.1, Mac OS 9.2.2, NeXTSTEP 3.3 and
  Mac OS X 10.4 (through Infinite Mac's embed).
- **6 more behind a flag** (`VITE_PCS=1`, always on in test builds): FreeDOS and KolibriOS (free, hosted by
  TestOS); Windows 3.1, 95, 98 and XP from **your own disk image**.
- **Switch eras without reloading.** Each PC is torn down cleanly before the next one boots (leak-tested).
- **Saved machines.** Leave a PC and come back to it exactly where you were; states live in your browser
  (OPFS), never on a server.
- **Bring your own disk.** Drop in a raw `.img` or an `.iso`; it's checked (MBR, VHD/VDI/VMDK detection with
  conversion hints), stored only in your browser, and remembered next visit. An ISO boots as a CD-ROM, so you
  can install an OS from your own install disc.
- **Fast after the first visit.** The v86 WebAssembly compiles once per visit, picking a card prefetches what
  it needs, and a service worker keeps the free PCs working offline.
- **Strict by default.** A tight Content Security Policy, cross-origin isolation, a sandboxed Mac frame, and
  supply-chain hardening (see [SECURITY.md](SECURITY.md)).
- **Fails gracefully.** Offline, Infinite Mac down, storage full, a frozen guest, a corrupt save or the wrong
  kind of file: each ends in a clear message with a way out, and each is covered by a browser test.

## Quick start

You need [pnpm](https://pnpm.io) 9. Node 22 is fetched for you (`.npmrc` pins it).

```bash
git clone https://github.com/javocruz/retro-os.git
cd retro-os
pnpm install
make dev      # http://localhost:5173
```

Pick **Mac OS 8.1** and press **Power on**. For the PCs too, run `make images` (downloads FreeDOS and KolibriOS,
GPL, and checks their SHA-256) and start with `VITE_PCS=1 make dev`.

Or run the production build in Docker, with the same headers production sends:

```bash
docker build -t testos .
docker run --rm -p 8080:8080 testos   # http://localhost:8080
```

## Things people use it for

- **Show someone what computers used to be like** without setting up a VM: a class, a museum kiosk
  (full-screen mode), a talk.
- **Self-host it** for your school, club or LAN party; it's a static site
  ([docs/SELF_HOSTING.md](docs/SELF_HOSTING.md)).
- **Try your own hobby OS or old disk image** in a browser: add it as a system in a few lines
  ([docs/ADDING_A_SYSTEM.md](docs/ADDING_A_SYSTEM.md)).
- **Borrow the parts.** The `Machine` interface, the v86 adapter (compile-once WASM, pause on hidden tabs,
  watchdog, saved states), the OPFS storage with schema migrations and quota handling, and the CSP/COEP setup
  are all small, typed and tested.

## How it works

```
Launcher (React)            timeline, system panel, dialogs, storage manager
  └─ Machine interface      src/machines/types.ts: boot, pause, resume, saveState, destroy …
       ├─ v86 adapter       src/machines/v86.ts       PCs: FreeDOS, KolibriOS, your own Windows disk
       └─ Infinite Mac      src/machines/infinite-mac.ts   Macs and NeXT, in a sandboxed iframe
Storage (OPFS)              src/storage/: disk images, saved states, quota, versioned metadata
```

Every system is one entry in [`src/systems.ts`](src/systems.ts). The launcher never knows which emulator is
running; it talks to a `Machine`. More detail: [HANDBOOK.md](HANDBOOK.md) (the original brief) and
[docs/RESEARCH.md](docs/RESEARCH.md) (how each system boots, measured timings, decisions).

## PCs are off in the public build

The production build shows only Mac and NeXT, and ships no PC software: no v86 code or WebAssembly, no BIOS
files, no disk images (`make budgets` fails if any slip in). The PC code (v86, FreeDOS, KolibriOS, bring-your-own
Windows) stays in the repo for contributors: build with `VITE_PCS=1 pnpm build` (or `VITE_TEST_HOOKS=1`, which
the Playwright tests use) to get the full 12-system timeline.

![KolibriOS running inside a TestOS build with PCs on](docs/screenshots/readme-kolibrios.png)

## Known limitations

- **Macs and NeXT need a mouse to enter.** Infinite Mac's embed swallows Tab and hides Esc from the page around
  it, so a keyboard user who tabbed into it could not get back out. To avoid that trap, the Mac screen is left out
  of the tab order: click it to use it, click outside it to leave. The launcher itself (timeline, Power on, the
  overlay bar, dialogs) works fully from the keyboard.
- Macs and NeXT need a connection, since they run on infinitemac.org.

## What this project hosts, and what it never will

The public site hosts only TestOS's own code. A build with PCs on also serves the v86 emulator and BIOS files and
two free operating systems (FreeDOS, KolibriOS). **It never hosts Apple or Microsoft software or ROMs.** Macs and NeXT run from Infinite Mac's public
embed; Windows runs only from a disk image you supply from media you own, and that file never leaves your
browser. Details in [docs/LEGAL.md](docs/LEGAL.md). Please don't open issues or PRs that add, link to or ask for
copyrighted system images.

## Development

```bash
make check     # lint, typecheck, unit tests (with an 85% coverage floor)
make smoke     # builds, serves and runs the Playwright browser tests (boots FreeDOS for real)
make budgets   # gzip size budgets for the launcher and emulator
ALL_BROWSERS=1 pnpm exec playwright test tests/smoke   # also Firefox and WebKit
```

See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. The roadmap is in
[docs/plans/2026-11-23-retroos-roadmap.md](docs/plans/2026-11-23-retroos-roadmap.md).

The repo also carries the instructions its AI coding agents work from ([AGENTS.md](AGENTS.md), `.claude/`,
`docs/agent/`, `docs/plans/`). They double as a precise record of the project's rules and decisions.

## Credits

- [Infinite Mac](https://infinitemac.org) by Mihai Parparita, which runs every Mac and NeXT system here.
- [v86](https://github.com/copy/v86) by Fabian Hemmer and contributors, the x86 emulator behind every PC.
- [FreeDOS](https://www.freedos.org) and [KolibriOS](https://kolibrios.org), the free systems anyone can boot.
- [SeaBIOS](https://www.seabios.org) and VGABIOS. Full list with versions and licences:
  [docs/THIRD_PARTY.md](docs/THIRD_PARTY.md).

## Licence

TestOS's own code is [MIT](LICENSE). Bundled third-party components keep their own licences
([docs/THIRD_PARTY.md](docs/THIRD_PARTY.md)). The operating systems themselves belong to their owners.
