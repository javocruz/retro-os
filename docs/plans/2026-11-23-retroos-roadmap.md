# TestOS roadmap: from working v1 to the best version

Status: **proposed, waiting for the owner's OK** (2026-11-23). Decisions D1-D4 are approved as recommended in
docs/RESEARCH.md; the name is TestOS (renamed from RetroOS on 2026-11-23).

## Where we are

Everything in v1 boots for real: 6 Mac/NeXT systems through Infinite Mac's embed, FreeDOS and KolibriOS on v86,
Windows from the visitor's own disk. Saved states, bring-your-own disks, a leak-tested switcher, CI in three
browsers. See docs/plans/2026-11-23-overnight-build.md.

### Measured (2026-11-23, Chromium, local server)

| What                                                          | Time                          |
| ------------------------------------------------------------- | ----------------------------- |
| Launcher interactive (DOMContentLoaded)                       | 68 ms                         |
| FreeDOS: click → emulator running / → DOS prompt (first boot) | 398 ms / 779 ms               |
| FreeDOS: same, second boot in the same page                   | 144 ms / 520 ms               |
| KolibriOS: click → running; resume from saved state           | 279 ms; 141 ms (state: 24 MB) |
| Mac System 7.5.3 through the embed: click → loaded            | 1.9 s                         |

**What the numbers say:** once bytes are on the machine, everything is fast. The real costs are the network
(the 2 MB v86 WASM went out uncompressed and was fetched again on every boot; Mac disks stream from Infinite
Mac) and guest boot time (which snapshots skip). The plan is shaped around that.

## Principles

1. **Robust before complex.** Every piece of complexity has to buy speed, reliability or something a visitor
   notices. Capability is the goal; complexity is its cost.
2. **Measure, then optimise.** Each speed item has a number before and after, and a budget test in CI so it
   can't quietly regress.
3. **Real, honest, legal.** Real systems only; replays are labelled; we never host Apple or Microsoft code.
4. **One interface.** Everything new that runs a machine goes behind `Machine` (src/machines/types.ts).
5. **Every milestone ends green**: `make check`, smoke in Chromium, Firefox and WebKit, the leak test, and a
   review by the `reviewer` subagent before merging. From now on work happens on branches with pull requests,
   not directly on `main`.

## Targets

| Experience                                     | Today (local)               | Target on a fast 4G connection                  |
| ---------------------------------------------- | --------------------------- | ----------------------------------------------- |
| Launcher first visit, interactive              | 68 ms                       | < 1 s                                           |
| A free PC, first visit, click → usable desktop | 0.8 s + downloads (~2.5 MB) | < 1.5 s                                         |
| A free PC, repeat visit                        | 0.5 s                       | < 300 ms (snapshot + cache)                     |
| Switching between two PCs already visited      | ~0.6 s incl. animation      | < 600 ms                                        |
| A Mac, click → loaded                          | 1.9 s                       | Infinite Mac's own speed, plus < 100 ms of ours |
| Works offline (PCs)                            | no                          | yes, after one visit                            |

Size key: **S** under half a day, **M** one to two days, **L** three or more.

---

## M8 Foundations (S-M)

Groundwork the later milestones rely on.

- **8.1 Branch workflow:** feature branches, PRs, `reviewer` subagent before merge, CI required to merge. (S)
- **8.2 Boot timeline instrumentation:** `performance.mark` for power-on (the click itself), code-loaded,
  assets-loaded, running and desktop, where desktop is a per-system signal (FreeDOS's `A:\>` prompt, KolibriOS
  switching to graphics). A `?debug=perf` overlay shows the timeline. **Built:** PCs report all five phases;
  Infinite Mac reports code-loaded and running only, because the embed can't say "desktop" without streaming
  every frame to us; Windows has no reliable desktop signal yet. (M)
- **8.3 Capability report:** detect cross-origin isolation, SharedArrayBuffer, a working OPFS (a real write),
  AudioWorklet, pointer lock and WASM SIMD in one module; show it in About; the UI adapts (e.g. "this browser will
  run slowly"). (S)
- **8.4 Error boundaries:** a crash in a machine or panel shows a recoverable message and leaves the launcher
  usable. (S)
- **Done when:** a PC boot records every phase in order from the click, About lists capabilities, the blocked
  and slow paths are tested, and injected crashes in the machine and the panel are recovered in e2e tests.

## M9 Speed (M-L), the biggest wins first

- **9.1 Cache headers and compression for production:** immutable, year-long caching for hashed assets, emulator
  files and free images in `public/_headers`; check that Cloudflare compresses `application/wasm` (2 MB → about
  385 KB gzip, less with Brotli). (S)
- **9.2 Compile the v86 WASM once per visit:** `WebAssembly.compileStreaming` into a shared `Module`, handed to
  v86 through its `wasm_fn` option. Every later boot skips both download and compile. (S)
- **9.3 Service worker:** a hand-written worker (about 150 lines, no framework) that is cache-first for hashed
  assets, BIOS, WASM and free images, network-first for `index.html`, and versioned by build hash. PCs then work
  offline after one visit. Watch: cached responses must keep COOP/COEP-compatible headers. (M)
- **9.4 Prefetch on intent:** selecting a PC card preloads libv86, the WASM and its disk; selecting a Mac card
  adds a `preconnect` to infinitemac.org. Respect Save-Data and slow connections (`navigator.connection`). (S)
- **9.5 Instant boot from prebuilt snapshots: deferred, by measurement.** The free systems already reach a
  usable screen fast (FreeDOS prompt ~1.3 s from the click, KolibriOS running in ~0.3 s), and a snapshot would
  add a multi-megabyte download and a rebuild on every v86 upgrade to save about a second. Returning visitors
  already resume from their own saved state in ~150 ms. Revisit if a heavier free system joins the roster.
- **9.6 Smaller saved states: deferred.** States are 24 MB at most today; compression would cost save time to
  save space nobody has run short of. Revisit with the storage manager (10.1).
- **9.7 Spike: v86 off the main thread: deferred** until profiling shows launcher jank while a guest runs;
  v86 has no supported worker mode, so this is research, not a feature.
- **9.8 Budgets in CI:** launcher JS ≤ 90 KB gzip, total first-visit bytes per free PC ≤ 2.6 MB, and
  boot-to-prompt within the targets above, with headroom for CI machines. (S)
- **Done when:** the WebAssembly downloads once per visit, selecting a PC prefetches it, a PC that booted
  once works offline (tested in Chromium and Firefox), and size budgets fail CI.
- **Built:** 9.2, 9.3, 9.4 in full. 9.1's caching rules are in `_headers`, but whether Cloudflare compresses
  `application/wasm` is only checkable after the first deploy (M13); until then the 420 KB WASM budget assumes
  it does. 9.3 uses stale-while-revalidate (not cache-first) for emulator files and free images, so a fixed
  file can still be updated; a release replaces the app cache only once old tabs close. 9.8 covers size
  budgets (launcher JS 81 KB, CSS 3 KB, v86 code 89 KB, WASM 374 KB, all gzip); the first-visit-bytes and
  boot-time budgets are not built yet.

## M10 Robustness (M-L)

- **10.1 Storage manager:** check `navigator.storage.estimate()` before saving a disk or state; a panel listing
  saved disks and states with sizes and Delete; least-recently-used cleanup of old states when space runs low;
  ask for persistent storage at the moment a visitor saves something big. (M)
  Status: done (`src/storage/quota.ts`, Storage dialog in `src/launcher/StorageContent.tsx`). Margin is
  max(50 MB, 10% of quota) capped at 1 GB; only saved states are evicted, never visitors' disk images.
- **10.2 Deeper disk checks:** read the partition table (MBR signature 0x55AA). Recognise VHD, VDI and VMDK
  headers and explain how to convert them; recognise an ISO (`CD001`) and offer to boot it as a CD-ROM, which
  lets visitors install Windows in the browser from their own install CD (slow, but real). (M)
  Status: done (`src/storage/disk-format.ts`; ISOs boot in v86's cdrom drive, metadata v2 carries `media`).
  Next: installing an OS onto a blank hard disk from an ISO (needs a blank-disk creator and a hdd+cdrom boot).
- **10.3 Infinite Mac health and fallback:** a soft timeout ("still loading, Infinite Mac is busy") at 20 s and
  a hard one at 5 min; detect being offline; if Infinite Mac is unreachable, say so plainly and offer the
  recorded boot video (from M12). (M)
  Status: soft/hard timeouts, offline and unreachable (HEAD probe of /embed) are done; the recorded boot-video
  fallback is pending M12, which doesn't exist yet.
- **10.4 Watchdog:** if v86's instruction counter stops moving while the machine should be running, offer
  "This machine seems frozen: Restart". (S) Done: sampled every 2 s, frozen after 10 s; idle FreeDOS and
  KolibriOS keep the counter moving (HLT plus timer interrupts), so they don't trip it.
- **10.5 Pause in the background:** pause v86 when the tab is hidden and resume on return; use the embed's
  `auto_pause`. Saves laptop battery. (S) Done (PCs: pause on `visibilitychange`; Macs: `auto_pause=true`).
- **10.6 Versioned storage formats:** a schema version in the JSON stored next to each disk and state, with
  migrations, so a future update never loses a visitor's disk or saved machine. (S)
  Status: done (`src/storage/migrate.ts`; images at v2, states at v1). Metadata from a newer deploy is left
  untouched, never deleted.
- **10.7 Security headers:** a Content Security Policy that only allows our own scripts, frames from
  infinitemac.org and nothing else; `Permissions-Policy`; `Referrer-Policy`. Tested against the deployed preview.
  (S) Status: shipped early with the security hardening PR (#2); `connect-src` now also allows infinitemac.org
  for the 10.3 health probe. Testing against a deployed preview waits for a deploy target.
- **Done when:** each failure (offline, Infinite Mac down, storage full, corrupt state, frozen guest, wrong file)
  has an e2e test that ends in a clear, recoverable message. Covered by `tests/smoke/storage.spec.ts`,
  `robustness.spec.ts` and `disks.spec.ts`.

## M11 Testing depth (M)

- **11.1 Nightly Infinite Mac canary:** a scheduled GitHub Action boots every Mac through the embed, checks that
  real frames arrive (not black), and opens an issue in our repo if one fails. This is how we learn their embed
  changed before visitors do. (M)
- **11.2 Visual regression:** Playwright screenshot comparisons of the launcher states (panel, running,
  bring-your-own, error, phone). (S)
  Status: done locally (tests/visual, `make visual`); CI job added, not yet run on GitHub.
- **11.3 Soak test:** 100 switches across PCs nightly, checking live emulator count and heap growth; Mac switches
  check that no iframes or message listeners are left behind. (S)
- **11.4 Coverage floor:** 85% lines on the code with no UI (storage, layout, adapters' helpers), enforced in CI.
  (S)
  Status: done (vite.config.ts `coverage`, enforced by `pnpm test`; 92.5% lines). See 2026-11-26-m11-testing.md.
- **11.5 Keyboard-only test:** the whole demo flow without a mouse, plus axe on every state and dialog. (S)
  Status: done (tests/smoke/keyboard.spec.ts, all three engines). See 2026-11-26-m11-testing.md.
- **Done when:** nightly jobs are green for a week and a deliberately broken embed URL opens a canary issue.

## M12 Product depth (L)

- **12.1 Era drawer:** for each system, its release date, what changed, three things to try (already there),
  and screenshots **we capture ourselves** with a Playwright job (never copied from Version Museum, which we
  only link to). (M)
- **12.2 Boot videos:** short WebM clips of each system booting, recorded from our own emulators by Playwright.
  Phones see them (HANDBOOK 7.5); they're also the fallback when Infinite Mac is down. Vista and 7 videos need
  you to record them from your own licensed VM. (M)
- **12.3 Save a screenshot:** a button that downloads the guest screen as a PNG (v86's
  `screen_make_screenshot`; the embed's `screen_update_messages`). (S)
- **12.4 Free software shelf for PCs:** a second hard disk of freely redistributable DOS software (GPL games and
  tools on FreeDOS), each listed in THIRD_PARTY.md with its licence. (M)
- **12.5 Bring-your-own guide:** a page with exact QEMU steps for making a Windows 95/98 image from your own
  disc, plus the ISO-install path from 10.2. (S)
- **12.6 Fullscreen kiosk mode:** the controls hide in fullscreen and appear at the top edge; switch eras with a
  keyboard shortcut once input is released. (S)
- **12.7 Installable app (PWA):** manifest and icons, built on 9.3. (S)
- **12.8 Spanish translation:** only if you want it. (M)
- **Done when:** every system has its drawer, video and screenshots, and a phone visitor gets a complete
  experience without booting anything.

## M13 Launch (M)

- **13.1 Cloudflare Pages:** production, a preview for every PR, headers checked automatically on the preview
  URL, smoke tests run against it (`BASE_URL`). (M)
- **13.2 Domain:** your choice (TestOS is a generic name, so pick something
  distinctive), plus share-card image, meta tags and sitemap. (S)
- **13.3 Analytics (your decision):** Cloudflare Web Analytics is cookieless and needs no consent banner;
  anything else needs a privacy review. (S)
- **13.4 Gates:** a reply from Infinite Mac's maintainer before public launch; a follow-up on v86 issue #1680
  (offer the PR). (S)
- **Done when:** the public URL passes the smoke tests from a clean browser and the launch gates are cleared.

## M14 Own the Mac stack (L, after launch)

Removes the single biggest dependency (D3's main con) without hosting Apple code.

- **14.1 Spike:** run Infinite Mac's open-source WASM cores (Basilisk II, SheepShaver, Mini vMac; GPL, with
  Infinite Mac's Apache-licensed glue) behind our `Machine` interface, with a ROM and disk the visitor supplies.
  Two days, then go/no-go. (M)
- **14.2 Build it** if the spike says go: a second Mac engine, chosen per system or used automatically when the
  embed is unreachable and the visitor has their own ROM. Mac saved states if the cores allow it. (L)
- **Done when:** with Infinite Mac blocked in the browser, a visitor with their own ROM and disk still boots Mac
  OS 8.1.

---

## Should TestOS be written in Rust?

**No for the app; maybe later for one tool.**

- **The heavy computing is already compiled code.** v86's CPU core is Rust compiled to WebAssembly; Infinite
  Mac's cores are C++ and Rust compiled to WebAssembly. Our code decides which machine to run, draws the
  launcher, moves bytes between storage and the emulator. That is DOM work and waiting on network and disk.
- **Amdahl's law:** speeding up a part of the work can only save the time that part takes. Our TypeScript is a
  sliver of each boot; the measured costs are downloads and guest boot time, which M9 attacks directly.
  Rewriting the launcher in Rust would save microseconds and cost a lot.
- **It would make things slower to build and probably slower to run:** a second toolchain, longer builds, a
  larger download, and every DOM update would cross the JavaScript ↔ WebAssembly boundary.
- **Where Rust would earn its place:** converting VDI, VMDK or VHD disks to raw _in the browser_ (10.2), so
  VirtualBox and VMware users can just drop their file. That is streaming byte work over large files, which
  WebAssembly is good at. Treat it as an optional add-on to 10.2.
- **Ways to touch Rust that do help:** contributing fixes like #1680 upstream to v86, whose core is Rust.

## Risks

| Risk                                      | Likelihood | Mitigation                                                            |
| ----------------------------------------- | ---------- | --------------------------------------------------------------------- |
| Infinite Mac changes or limits its embed  | medium     | courtesy note now; nightly canary (11.1); own Mac engine (M14)        |
| Hosting cost if traffic spikes            | low        | only small files on our side; Cloudflare doesn't charge for downloads |
| Snapshots break on a v86 upgrade          | medium     | fingerprints include the version; CI rebuilds snapshots (9.5)         |
| Browser storage cleared or full           | medium     | storage manager, size checks, clear messages (10.1)                   |
| Off-main-thread v86 not feasible          | medium     | it's a time-boxed spike (9.7); the rest doesn't depend on it          |
| Scope creep from "as complex as possible" | high       | principle 1; each milestone has a definition of done                  |

## Suggested order

M8 → M9 → M10 → M11 can mostly overlap after M8; M12 and M13 follow; M14 after launch. M9 and M10 give the
biggest visible gains. Several items are independent of each other (for example 9.1-9.4 and 10.1-10.2) and can
run in parallel sessions on separate branches.
