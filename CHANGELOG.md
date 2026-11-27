# Changelog

All notable changes. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project uses [semantic versioning](https://semver.org).

## [Unreleased]

## [0.1.0] - 2026-11-27

First public release.

### Added

- **Launcher**: a 1984 → 2009 timeline with Mac and NeXT above the line and PCs below; keyboard, mouse and
  scroll navigation; three things to try for every system; synthesised CRT sound on power-on and switching.
- **12 systems**: System 1, System 7.5.3, Mac OS 8.1, Mac OS 9.2.2, NeXTSTEP 3.3 and Mac OS X 10.4 through
  Infinite Mac's embed; FreeDOS and KolibriOS hosted; Windows 3.1, 95, 98 and XP from the visitor's own disk.
- **One `Machine` interface** with adapters for v86 and the Infinite Mac embed.
- **Saved machines**: PCs save on leave and resume where the visitor left off.
- **Bring your own disk**: raw images and ISOs (booted as a CD-ROM), with MBR checks and VHD/VDI/VMDK
  detection; stored only in the visitor's browser (OPFS).
- **Foundations (M8)**: boot timeline instrumentation (`?debug=perf`), a capability report in About, error
  boundaries around machines and panels.
- **Speed (M9)**: v86 WebAssembly compiled once per visit, prefetch on intent, a service worker that keeps the
  free PCs working offline, cache rules, and gzip size budgets in CI.
- **Robustness (M10)**: storage manager with quota checks and eviction of old saves, disk-format checks,
  Infinite Mac health checks with soft and hard timeouts, a frozen-guest watchdog, pause in background tabs,
  versioned storage metadata with migrations.
- **Security**: strict CSP, cross-origin isolation, a sandboxed Mac frame, pinned and least-privilege CI,
  no dependency install scripts.
- **Open source**: MIT licence, contributor guide, code of conduct, issue and PR templates, a self-hosting
  guide and a Docker image that serves the production headers.

[Unreleased]: https://github.com/javocruz/retro-os/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/javocruz/retro-os/releases/tag/v0.1.0
