# Research (M1)

Answers to every "(verify)" item in HANDBOOK.md, checked on 2026-11-23. Sources are the cloned repos
(`research/`, gitignored), live HTTP checks and boots in our own app. Anything still unconfirmed says so.

## Headline finding: Infinite Mac has an official embed

Infinite Mac publishes an iframe embed (`https://infinitemac.org/embed?...`) with a postMessage control API
(pause, unpause, mouse, keyboard, load disk; notifications for loaded, exited, error and screen frames).
Docs: https://infinitemac.org/embed-docs and `src/embed-types.ts` in its repo.

- Its responses carry `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Opener-Policy: same-origin`
  and `Cross-Origin-Resource-Policy: cross-origin`, and no `X-Frame-Options`, so it can be framed inside our
  cross-origin-isolated page and still get `SharedArrayBuffer` (we add `allow="cross-origin-isolated"`).
- **Proven in our app:** System 1.0 and Mac OS 8.1 boot inside our page through `src/machines/infinite-mac.ts`.
- **Gotcha:** passing `screenSize` takes the embed out of "embed" mode and it draws its own bezel and
  drawers. Size the iframe instead and pass `screen_scale` for crisp integer scaling.
- **What it changes:** every Mac and NeXT system can be real without us hosting a single Apple file.
  See the D1-D5 recommendations at the end.

## Prior art

| Project                                       | Licence                                                                                   | What it gives us                                                                                                                                             | Status                                                    |
| --------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Infinite Mac (github.com/mihaip/infinite-mac) | Apache-2.0 (app); emulator cores are separate repos under their own licences (mostly GPL) | Embed for every classic Mac, NeXT and early Mac OS X; prebuilt WASM cores in `src/emulator/worker/emscripten` (20 MB)                                        | **verified** (clone + live embed)                         |
| v86 (github.com/copy/v86, npm `v86`)          | BSD-2-Clause                                                                              | x86 PC emulator; npm package 0.5.476 ships `libv86.mjs`, `v86.wasm`, `v86.d.ts`; BIOS not included (SeaBIOS, LGPL, vendored from the repo at commit 9457e7a) | **verified** (installed, FreeDOS boots in our app)        |
| PCjs (pcjs.org)                               | MIT (verify for the current site)                                                         | Early IBM PCs, DOS, Windows 1-3.x                                                                                                                            | not needed: v86 covers the same systems                   |
| js-dos (js-dos.com)                           | GPL-2.0 (DOSBox)                                                                          | DOS games                                                                                                                                                    | not needed for v1                                         |
| qemu-wasm (ktock)                             | GPL-2.0                                                                                   | QEMU in the browser; demos are Alpine Linux and Raspberry Pi BusyBox; upstream QEMU merged 32-bit TCI wasm support in 2025, 64-bit TCG still in patches      | **no evidence it boots Windows**; not a route to XP today |

### Infinite Mac: which emulator runs which system (from `src/defs/disks.ts`, `machines.ts`)

| System                         | Infinite Mac disk name  | Default machine            | Emulator                  |
| ------------------------------ | ----------------------- | -------------------------- | ------------------------- |
| System 1.0 (Jan 1984)          | `System 1.0`            | Mac 128K                   | Snow (Rust, by Thomas W.) |
| System 7.5.3 (Mar 1996)        | `System 7.5.3`          | Quadra 650                 | Basilisk II               |
| Mac OS 8.1 (Jan 1998)          | `Mac OS 8.1`            | Quadra 650                 | Basilisk II               |
| Mac OS 9.2.2 (Dec 2001)        | `Mac OS 9.2.2`          | Power Macintosh G3 (Beige) | SheepShaver               |
| NeXTSTEP 3.3 (Dec 1994)        | `NeXTSTEP 3.3`          | NeXTstation Turbo Color    | Previous                  |
| Mac OS X 10.4 Tiger (Apr 2005) | `Mac OS X 10.4 - Tiger` | iMac G3 233 MHz            | DingusPPC                 |

Infinite Mac also has Mac OS X 10.0-10.3, BeOS and A/UX. So **Previous (NeXT) and DingusPPC (early OS X) do run
in WASM**, which answers two handbook "(verify)" items.

### Infinite Mac disk format (for our own chunk store)

- 256 KB chunks (`scripts/import-disks.py`), each named by `blake2b(chunk, digest_size=16, salt=b"raw")` hex.
- All-zero chunks are not stored; the manifest records `""` and the reader synthesises zeros.
- Manifest: `{ name, totalSize, chunks: string[], chunkSize, prefetchChunks? }`. Chunks are deduplicated
  across disks (same hash → same file). Served from Cloudflare R2.
- Reads happen in a Web Worker, synchronously from the emulator's point of view (SharedArrayBuffer + Atomics,
  with a slower fallback when isolation is missing).

### v86 facts

- Boots well: FreeDOS, MS-DOS, Windows 1.01, 3.x, 95, 98, ME, NT, 2000 ("reasonably well"); Linux 32-bit;
  KolibriOS. **verified** (README).
- Windows XP: "works under certain conditions" (issues #86, #208). Its XP guide reports roughly 3-4 minutes to a
  usable Start button in Chromium, occasional hangs after boot, and a "Maximum call stack size exceeded"
  error unless the PC type is set to "Standard PC". **XP stays experimental.**
- Save and restore: `save_state(): Promise<ArrayBuffer>` and `initial_state` / `restore_state`; a state only
  restores into an emulator with the same options and disks. States ending in `.zst` are decompressed
  automatically. **verified** (`v86.d.ts`).
- Disks: `{ url, async: true, size }` uses HTTP Range requests; `use_parts: true` + `fixed_chunk_size` fetches
  `url-<start>-<end>` part files (good for static hosting; `tools/split-image.py`). A `File` object is accepted
  directly and read in slices when ≥256 MB, which is exactly what bring-your-own needs (OPFS hands back `File`s).
- Volume is only reachable through v86's internal bus, so our adapter reports `capabilities.volume = false`.
- Keyboard is captured on the whole window by default; the adapter disables it until the visitor clicks in.

## Licences of the emulators we touch

| Component                                                                      | Licence                       | How we use it                                      | Obligation                                                              |
| ------------------------------------------------------------------------------ | ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------- |
| v86                                                                            | BSD-2-Clause                  | npm dependency, bundled                            | keep the copyright notice (THIRD_PARTY.md)                              |
| SeaBIOS / VGABIOS (from v86 `bios/`)                                           | LGPL-3.0 / LGPL-2.1           | served from `public/emulators/v86/`                | ship the licence (done) and link the source                             |
| Infinite Mac + its cores (Snow, Basilisk II, SheepShaver, Previous, DingusPPC) | Apache-2.0 + GPL/MIT per core | **not shipped by us**: framed from infinitemac.org | attribution only; no source obligation because we don't distribute them |
| FreeDOS                                                                        | GPL-2.0                       | hosted test image                                  | link to source (freedos.org)                                            |
| KolibriOS                                                                      | GPL-2.0                       | hosted test image                                  | link to source (kolibrios.org)                                          |

## Legal items

- **System 7.5.3 "free" status (unresolved).** Apple did post 7.5.3 (and later 7.0.1, 7.5.5 updates) on its
  support site in the late 1990s, and archives of that support page exist. I could not find the licence text
  itself; the copy bundled with the installer is the place to check. With the embed this matters much less:
  Infinite Mac hosts the images, not us.
- **Infinite Mac's own status:** live and public in Nov 2026 (embed tested). Its repo includes ROM files under
  `src/Data/`; **we never copy them**.
- **Windows:** no change. We host nothing Microsoft-owned; Windows is bring-your-own on v86.

## Performance measured in our app (built-in Chromium on the owner's Mac, 2026-11-23)

"Loaded" is click → the emulator's own "running" signal. "Desktop" is what the screen showed when checked.

| System        | Engine              | Loaded | What the screen showed                                   |
| ------------- | ------------------- | ------ | -------------------------------------------------------- |
| FreeDOS       | v86                 | ~2 s   | `A:\>` prompt by 8 s                                     |
| KolibriOS     | v86                 | ~2 s   | full graphical desktop by 10 s                           |
| System 1.0    | embed (Snow)        | < 5 s  | Finder desktop by 10 s                                   |
| System 7.5.3  | embed (Basilisk II) | 4.3 s  | Finder desktop with Infinite HD by 15 s                  |
| Mac OS 8.1    | embed (Basilisk II) | < 5 s  | Finder desktop by 20 s                                   |
| Mac OS 9.2.2  | embed (SheepShaver) | 3.3 s  | "Mac OS 9.2 / Starting Up" at 20 s                       |
| NeXTSTEP 3.3  | embed (Previous)    | 4.1 s  | NeXT "Loading from disk" at 30 s                         |
| Mac OS X 10.4 | embed (DingusPPC)   | 4.4 s  | grey Apple boot screen still at 45 s (expected: minutes) |

### Gotcha: the embed only starts after a real user click

A scripted `button.click()` creates the iframe but Infinite Mac never sends `emulator_loaded` (tested with
System 7.5.3 and Mac OS 8.1). A trusted click (a person, or Playwright's `click()`) starts it every time.
So: **never auto-boot a Mac on page load or from a deep link; always show a "Power on" button.** That matches
the handbook's plan anyway (the power-on click is also the audio-autoplay gesture).

### Gotcha: big guest screens

NeXTSTEP (1120×832), Tiger (1024×768) and KolibriOS (1024×768) are larger than a laptop's machine area. The
launcher scales the frame down with a CSS transform when integer scaling can't fit (slightly soft, but whole).

## Hosting cost (Cloudflare R2, checked 2026-11-23)

$0.015 per GB-month storage (first 10 GB free), $0.36 per million reads (first 10 million free), **no egress
fees**. Because the Macs come from Infinite Mac's embed, we only host the app, BIOS and two floppies (~2 MB):
the free tier covers it.

## Decisions D1-D5

**D1-D4 approved by the owner on 2026-11-23 as recommended below; D5 is TestOS (renamed from RetroOS on 2026-11-23).**

| #                 | Recommendation                                                                                                                                                                                                       | Why                                                                                                                                                     |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 How real       | **(a) real for everything in v1.** Vista/7 get the honest fallback later.                                                                                                                                            | The embed makes every Mac and NeXT system real at no hosting cost; v86 makes every PC real.                                                             |
| D2 Who can use it | **(c) public site.** Macs and NeXT via Infinite Mac's embed; free PC systems hosted; Windows bring-your-own.                                                                                                         | We host nothing Apple- or Microsoft-owned.                                                                                                              |
| D3 Build approach | **(b) our own launcher, embedding Infinite Mac for Apple systems** instead of forking it or rebuilding its emulator pipeline. Keep the `Machine` interface so a self-hosted Mac adapter can replace the embed later. | Weeks of emulator and disk work become one adapter. Risk: we depend on a third-party site; mitigate by asking its maintainer before launch (see below). |
| D4 Stack          | **Vite + React + TS (pnpm), Cloudflare Pages.** R2 only if we ever self-host disks.                                                                                                                                  | Matches the handbook; static output.                                                                                                                    |
| D5 Name           | **TestOS** (chosen by the owner, 2026-11-23; first RetroOS, which clashed with several hobby projects).                                                                                                              | Generic name: pick a distinctive domain.                                                                                                                |

**Before a public launch:** tell Infinite Mac's maintainer what we are building and ask whether framing it is
welcome at our expected traffic (the embed is documented for exactly this, but courtesy matters and their
hosting bill is real). Credit Infinite Mac visibly in the launcher.

## Corrections to HANDBOOK.md

- Mac OS 7.5 shipped in September 1994; 7.5.3 (the free update) in March 1996. The roster uses 7.5.3, 1996.
- NeXTSTEP 3.3 shipped in December 1994, not 1995.
- Mac OS 8.1 shipped in January 1998 (the handbook's "1997-98" is right; the card says 1998).
- Infinite Mac already runs early Mac OS X (DingusPPC/PearPC) and NeXTSTEP (Previous) in WASM.
- v86 needs no qemu-wasm fallback for anything up to Windows 2000; XP is the only experimental Windows.
