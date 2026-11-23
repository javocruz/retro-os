# Retro OS: project handbook

A complete brief for building a web app that boots famous pre-2010 operating systems, the real ones and running
the way they used to, and lets people move between them. Written to be handed to a fresh chat or agent. Read it all
before writing code.

> **How to read this.** Facts checked during research are marked **(verified)**. Things that come from memory and
> must be checked before relying on them are marked **(verify)**. Do the "verify" items first; several decisions
> depend on them.

---

## 1. What we are building

**One sentence:** a launcher in the browser where you pick an era on a timeline, and the original operating system
from that era boots inside an emulator, with its real desktop, apps, sounds and quirks.

### Goals
- **Real, not recreated.** The actual Mac OS / Windows / NeXTSTEP code runs inside an emulator. No HTML/CSS
  imitations of the operating systems themselves (the launcher around them is ours).
- **Famous systems only, pre-2010.** A curated shortlist (section 4), not a museum of 1,700.
- **Feels like an object.** Picking an era, the boot, the startup sound: the moment of switching is the product.
- **Fast enough to enjoy.** First boot under ~10 s on a decent laptop for the light systems; instant on return
  visits (saved states, section 6.4).

### Non-goals (for v1)
- Not part of javicruz.dev. A separate project, repo and domain. (It can be linked from the portfolio later.)
- Not a full museum, not obscure systems, nothing after 2009.
- Not perfect on phones. Phones get a clear "best on a computer" screen plus a short video of each boot.
- No accounts, no uploads of user files to our servers.

---

## 2. The sources, and what each one teaches us

1. **https://irfansubasi.com/** (the inspiration)
   - A personal portfolio that boots like Windows XP: boot logo with his name and a progress bar, a login screen
     with his photo ("To begin, click your user name"), then an XP desktop. **(verified)**
   - How it's built **(verified by inspecting the live page)**: a **React app bundled with Vite**
     (`/assets/index-*.js`, `/assets/index-*.css`) that **recreates** XP in HTML/CSS with XP-style images
     (`bootLogo.png`). It also loads **js-dos** (`https://v8.js-dos.com/latest/js-dos.js`), a DOS emulator, so real
     DOS programs and games run inside its windows.
   - **Lesson:** the XP desktop there is an imitation; only the DOS parts are real. We want the reverse: the OS is
     real. Its boot → login → desktop sequence, though, is a great model for our launcher's feel.
2. **https://www.versionmuseum.com/**
   - A visual history of software: galleries per product. Classic Mac OS (System 1 to 9, 1984-2001, 56 images),
     Mac OS X (2001-2020, 59 images), Microsoft Windows (1985-2020, 88 images), plus Windows control panels and title
     screens. **(verified)**
   - **Use it for:** picking versions, checking what each one looked like, and writing the little caption for each
     era. **Don't copy its images:** "© Version Museum. All rights reserved." **(verified)**
3. **https://virtualosmuseum.org/readme/**
   - About 1,700 real operating systems and apps, already installed and configured, inside one Linux virtual machine
     with a custom launcher. Runs on a desktop computer under **QEMU, VirtualBox or UTM**; **nothing runs in a
     browser**; wants x86 hardware. **(verified)**
   - Licensing: its launcher, scripts and metadata are "licensed for non-commercial redistribution only". It leaves
     out commercial OSes less than 10 years old or still sold, and removes anything on request. **(verified)**
   - **Lesson:** proof the concept works, a model for a launcher with metadata per system, and a model for a
     takedown-friendly policy. Not a source of files for us.
4. **The two timeline images** (Mac OS 1983-2025, Windows 1.0-11): used to choose the shortlist in section 4.

### Prior art to study before building (verify each: current URL, license, what it supports)
- **Infinite Mac** (infinitemac.org, open source by Mihai Parparita). Runs real classic Mac OS in the browser by
  compiling Mac emulators to WebAssembly: Mini vMac, Basilisk II, SheepShaver, and (verify) DingusPPC / PearPC for
  early Mac OS X and Previous for NeXTSTEP. Disk images are split into chunks and streamed on demand (verify the
  details). **This is the single most important codebase to read.** It has also written blog posts about how it
  works; read them.
- **v86** (copy.sh/v86, github.com/copy/v86). An x86 PC emulator compiled to WebAssembly. Boots DOS, Windows
  1.x-98, 2000 and others in the browser, and can **save and restore the whole machine state**, which is how its
  demos start instantly. (verify which Windows versions it boots well today, and whether XP is usable.)
- **PCjs** (pcjs.org). Emulates early IBM PCs; runs DOS and Windows 1.0-3.x in the browser.
- **js-dos** (js-dos.com). DOS in the browser (DOSBox under the hood). What Irfan's site uses.
- **qemu-wasm** (verify: an experimental QEMU compiled to WebAssembly). A possible route to heavier systems.
- **98.css / XP.css / 7.css**: CSS that recreates those looks. Only for **our launcher chrome** if we want it, and
  for the fallback in section 7.4. Not for the OSes themselves.

---

## 3. Decisions to make first

Make these with the user before writing code. A recommendation is given for each.

| # | Decision | Options | Recommendation |
|---|----------|---------|----------------|
| D1 | How "real" | (a) real emulation for all; (b) hybrid: real where feasible, recreated for the heaviest; (c) recreation only | **(a) as the goal, (b) as the honest fallback** for Vista/7 (section 7.4). The user asked for real. |
| D2 | Who can use it | (a) public website; (b) local only, on your own machine; (c) public site, but visitors bring their own OS image for the risky ones | **(c)**: classic Mac publicly; Windows as "bring your own disk image". See section 5. |
| D3 | Build on Infinite Mac or from scratch | (a) fork Infinite Mac and add Windows via v86; (b) our own app that embeds emulators | **(b)**, using Infinite Mac's emulator builds and disk approach as reference (check its license first). Our own launcher is the product. |
| D4 | Stack | | **Vite + React + TypeScript, pnpm**, static hosting with a CDN (Cloudflare Pages/Workers + R2 for disk images). Matches the user's existing setup. |
| D5 | Name and domain | | Open. Must not contain "Mac", "Apple", "Windows" or "Microsoft" (trademarks). |

---

## 4. The shortlist: which systems, and how each one runs

Chosen for fame and influence, pre-2010. "Difficulty" means how hard it is to run well in a browser.

| # | System | Year | Why it matters | Guest machine | Emulator (browser) | Difficulty | Legal risk |
|---|--------|------|----------------|---------------|--------------------|------------|------------|
| 1 | Mac System 1 | 1984 | First popular graphical desktop | Mac 128K/512K/Plus (68000) | Mini vMac (WASM, as in Infinite Mac) | Easy, tiny | Medium (Apple ROM + system) |
| 2 | Windows 1.0 / 3.1 | 1985 / 1992 | Windows begins; 3.1 takes it mainstream | IBM PC / 386 | PCjs, or v86 with DOS | Easy | High (Microsoft) |
| 3 | Windows 95 | 1995 | Start button and taskbar | 486/Pentium PC | v86 | Medium | High |
| 4 | Mac OS 7.5 | 1996 | Classic Mac at its most common | Quadra (68040) | Basilisk II | Medium | Lower: Apple gave 7.5.3 away free (verify the terms) |
| 5 | Mac OS 8.1 | 1997-98 | "Platinum" grey look; the user's favourite | Quadra (68040) | Basilisk II | Medium | Medium |
| 6 | Windows 98 | 1998 | The peak of the 95 era, web built in | Pentium PC | v86 | Medium | High |
| 7 | Mac OS 9.2 | 2001 | Last classic Mac OS | PowerPC G3/G4 | SheepShaver | Medium-hard | Medium |
| 8 | NeXTSTEP 3.3 | 1995 | Became Mac OS X; the web was invented on it | NeXT (68040) | Previous (verify a WASM build exists) | Hard | Medium |
| 9 | Mac OS X 10.4 Tiger | 2005 | Aqua: pinstripes, glossy buttons, the Dock | PowerPC G4 | DingusPPC or PearPC (verify how usable) | Hard, heavy | Medium-high |
| 10 | Windows XP | 2001 | The most iconic Windows | Pentium 4 PC | v86 or qemu-wasm (verify it boots and is usable) | Very hard, very heavy | Highest (activation, Microsoft enforcement) |
| 11 | Windows Vista / 7 | 2007 / 2009 | Aero glass; end of the era | Modern PC | Not practical in a browser | Not feasible | Highest |

**Suggested order of work:** 1 → 5 → 3 → 6 → 7 → 4 → 2 → 9 → 8 → 10. Systems 11 (and 10 if it fails) use the
fallback in section 7.4.

**v1 (first public version): System 1, Mac OS 8.1, Windows 95, Windows 98, Mac OS 9.** Two Macs + two Windows +
the last classic Mac covers the story and stays light.

---

## 5. Legal: read before hosting anything

Not legal advice; a map of the risks so the user can decide (D2).

- **Every one of these operating systems is still copyrighted** by Apple, Microsoft or (for NeXTSTEP) Apple. Hosting
  a disk image publicly is distributing their software. Age doesn't change that.
- **ROMs are copyrighted too.** Mac emulators need a Mac ROM file, which is Apple's code. Same risk as the OS.
- **Classic Mac OS is the lower-risk end.** Apple published some versions for free download (System 7.5.3 is the
  usual example; verify the exact terms), and Infinite Mac has hosted classic Mac OS publicly for years without
  being taken down (verify current status). Still not a licence.
- **Windows is the higher-risk end.** Microsoft has taken down sites hosting Windows images. XP also needs a product
  key and activation, and sharing a key is its own problem.
- **Trademarks:** don't use "Mac", "Apple", "Windows" or "Microsoft" in the project name, logo or domain, and don't
  use their logos in **our** launcher. Inside the emulator, the real OS shows its own branding; that's expected.
- **Emulator licences:** most of these emulators are GPL (Basilisk II, SheepShaver, Mini vMac, DOSBox: verify each)
  or BSD (v86: verify). If we ship a GPL emulator's WebAssembly build, we must offer its source code and keep its
  licence notices. Keep a `THIRD_PARTY.md` listing every emulator, its version, licence and source link.

### Safer ways to run it (pick per system)
1. **Public, free-download Mac versions only.** Lowest risk for a public site.
2. **Bring your own disk image.** The visitor picks a disk image file from their own computer; it never leaves
   their browser (read it with the File API, store it in the browser's private storage, OPFS). We host nothing
   Microsoft-owned. The UI explains where people can legally get one (their own old install discs).
3. **Local only.** A version that runs on the user's own machine with their own images. No hosting at all.
4. **Takedown policy.** A plain page with a contact and the promise to remove anything on request, like the
   Virtual OS Museum.

**Recommended:** option 1 for the Macs that qualify, option 2 for Windows and anything uncertain, option 4 always.

---

## 6. Architecture

### 6.1 Overview
```
browser
 ├─ Launcher (React)           timeline / era picker, boot and login screens, settings, about
 ├─ Machine view               one emulator at a time, full window, with a small overlay bar
 │    └─ Emulator adapter       same interface for every emulator (6.2)
 │         └─ Emulator (WASM)   Mini vMac / Basilisk II / SheepShaver / v86 / ...
 ├─ Disk store                  streams disk chunks from the CDN; caches them (Cache API / OPFS)
 └─ State store                 saved machine states, per system, in OPFS
CDN (Cloudflare R2 + Pages)     static app, emulator .wasm files, disk image chunks, manifests
```

### 6.2 The emulator adapter (the core abstraction)
Every emulator gets wrapped in the same TypeScript interface, so the launcher never cares which one is running.

```ts
export interface Machine {
  /** Load the emulator and disks, then start booting. Reports progress for the launcher's boot screen. */
  boot(opts: { canvas: HTMLCanvasElement; onProgress(p: number, label: string): void; state?: ArrayBuffer }): Promise<void>
  pause(): void
  resume(): void
  /** Snapshot of the whole machine, if the emulator supports it (v86 does; check the Mac emulators). */
  saveState?(): Promise<ArrayBuffer>
  /** Keyboard and mouse: capture while focused, release on Esc held or the overlay button. */
  setInputCaptured(on: boolean): void
  setVolume(v: number): void
  /** Resize: keep the guest's resolution, scale the canvas with crisp pixels (image-rendering: pixelated). */
  resize(w: number, h: number): void
  destroy(): Promise<void>
}

export type SystemSpec = {
  id: string                 // 'macos-8.1'
  name: string               // shown in the launcher; descriptive, no trademarks in our own branding
  year: number
  family: 'mac' | 'windows' | 'next'
  emulator: 'minivmac' | 'basilisk2' | 'sheepshaver' | 'v86' | 'pcjs' | 'previous' | 'dingusppc'
  machine: Record<string, unknown>   // emulator settings: RAM, CPU, screen size, ROM file, etc.
  disks: { manifest: string; size: number }[]
  distribution: 'hosted' | 'bring-your-own' | 'local-only'
  notes: string              // one line for the timeline card, written by us
}
```

### 6.3 Disk images
- Disk images are big (System 1: ~1 MB; Mac OS 8: ~100-200 MB; Windows 98: ~200-500 MB; XP: GBs). Never download
  the whole thing up front.
- **Chunk them:** split each image into fixed-size pieces (start with 256 KB) named by content hash, plus a JSON
  manifest. The emulator's disk reads become chunk fetches; fetched chunks go into the Cache API so repeat visits
  are instant. (Infinite Mac does a version of this; read its implementation first.)
- **Writes stay local:** changes the user makes go to a copy-on-write layer in OPFS, so the hosted image never
  changes and "reset this machine" is just deleting that layer.
- Serve chunks from R2 behind the CDN with long cache headers (`immutable`), since names are content hashes.

### 6.4 Saved states (instant boot)
- Where supported (v86 for sure), save a snapshot right after the desktop appears, during the build, and host it.
  The visitor then "boots" in a second, after a short fake boot animation that is honest about being a replay
  (or skip the animation). Keep a "cold boot" button that does the real boot for people who want to see it.
- Per visitor, save their own state on leave (OPFS) so a machine resumes where they left it.

### 6.5 Browser requirements and gotchas
- **SharedArrayBuffer** (needed by threaded emulators; check which) requires cross-origin isolation: serve every page
  with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (or
  `credentialless`). This blocks third-party embeds that don't opt in; plan for it on day one.
- **Audio** only starts after a user click (browser autoplay rules). The "power on" click is that gesture.
- **Keyboard:** capture keys only while the machine is focused; give a visible, documented way out (hold Esc, or the
  overlay button). Map Cmd/Option/Ctrl sensibly per guest (Mac guests: Cmd ↔ Command; Windows guests: Ctrl, and a
  Start-key button).
- **Mouse:** absolute positioning where the emulator supports it; otherwise Pointer Lock with a clear hint.
- **Pixels:** scale the canvas by whole numbers when possible and use `image-rendering: pixelated` so 1984's pixels
  stay sharp.
- **Memory:** give each machine a RAM budget; unload the previous machine fully (`destroy`) before booting the next.

### 6.6 Repo layout
```
retro-os/
  HANDBOOK.md                 this file
  AGENTS.md / CLAUDE.md       short rules for agents (offer the user's `new-project` skill to scaffold)
  Makefile                    make dev | build | check | test | images
  apps/web/                   Vite + React + TS launcher
    src/launcher/             timeline, boot/login screens, settings
    src/machines/             one adapter per emulator + the Machine interface
    src/systems.ts            the SystemSpec list (section 4)
    src/storage/              disk chunk store, state store (Cache API, OPFS)
  emulators/                  pinned emulator builds (.wasm/.js), each with its LICENSE and source link
  tools/chunk-disk/           script: disk image → chunks + manifest (Python with uv, or Node)
  images/                     NOT committed; local disk images and ROMs (gitignored)
  docs/                       SPEC.md, plans/, THIRD_PARTY.md, LEGAL.md
```
- **Never commit disk images or ROMs.** Add `images/`, `*.img`, `*.dsk`, `*.iso`, `*.rom`, `*.vhd`, `*.qcow2` to
  `.gitignore` before the first image ever touches the folder.

---

## 7. The experience

### 7.1 Launcher
- A **horizontal timeline 1984 → 2009**. Each system is a card: year, name, one line on why it matters, and a
  screenshot **we took ourselves** from our own emulator (not Version Museum's).
- Mac and Windows on two rails (above/below the line), so you can see them evolve side by side, like the two
  timeline images.
- Arrow keys and a scroll wheel move along it; Enter powers on.

### 7.2 Switching between eras (the signature moment)
- **Power on:** the screen goes dark, the real OS's own boot (chime, happy Mac, Windows logo) plays because it's
  the real system booting.
- **Moving to another era:** the current machine fades out like a CRT switching off (a white line collapsing to a
  dot), then the next one powers on. Our own sound for the switch, not Apple's or Microsoft's.
- An overlay bar (hidden until the mouse reaches the top): era name, ← previous / next →, restart, reset disk,
  volume, full screen, "how to get out of the keyboard capture".

### 7.3 Inside each system: make it worth visiting
- Pre-install a few period-correct, freely redistributable apps and games where licences allow (shareware with
  redistribution rights, freeware). Check each licence and list it in `THIRD_PARTY.md`.
- A "readme" on each desktop, written by us: what was new in this version, three things to try.

### 7.4 Fallback for systems that can't run in a browser (Vista/7, maybe XP)
- Option 1: a **recorded video** of the real system booting and being used, captured from a local VM, with a
  "run it yourself" guide.
- Option 2: an honest **recreation**, clearly labelled as such, using 7.css / XP.css for the chrome. Only if the user
  accepts it for these two (D1).

### 7.5 Phones
- Detect small or touch-only screens: show the timeline, the short boot videos, and a "best on a computer" note.
  Allow trying System 1 (tiny and touch-friendly enough) as the exception.

---

## 8. Milestones (each with a definition of done)

**M0: Groundwork**
- Repo, Makefile, pnpm, Vite + React + TS, lint/format, CI that builds.
- `.gitignore` for images and ROMs before anything else.
- docs/SPEC.md (use the user's `spec-interview` skill) and docs/LEGAL.md filled in from section 5.
- Done when: `make check` passes in CI on an empty launcher page.

**M1: Research spike (2-3 days, no product code)**
- Run Infinite Mac locally; read how it builds and loads Mini vMac / Basilisk II / SheepShaver and streams disks.
- Run v86 locally with a Windows 98 image the user owns; try saving and restoring state.
- Resolve every "(verify)" in this handbook; write the answers into docs/RESEARCH.md.
- Done when: we know, for each system in section 4, the emulator, build, licence, image source and expected size.

**M2: One machine end to end (System 1)**
- Mini vMac adapter, disk streaming from local chunks, boot progress, audio, input capture, destroy.
- Done when: System 1 boots in the browser from chunked disks, the mouse works, and reloading boots faster from
  cache.

**M3: The Machine interface proven on a second emulator (Windows 98 on v86)**
- v86 adapter behind the same interface; saved state for instant start; bring-your-own-image flow (File API → OPFS).
- Done when: switching between System 1 and Windows 98 works without a page reload and without leaking memory
  (check the browser's memory tool after 10 switches).

**M4: Launcher and switching**
- Timeline, cards, power-on and switch animation, overlay bar, keyboard shortcuts.
- Done when: a person who has never seen it can pick an era, use it and switch to another without help.

**M5: v1 roster**
- Add Mac OS 8.1 (Basilisk II), Windows 95 (v86), Mac OS 9.2 (SheepShaver).
- Done when: all five boot, each has its readme, the legal page and THIRD_PARTY.md are complete.

**M6: Hosting**
- R2 bucket for chunks, Cloudflare Pages/Workers for the app, COOP/COEP headers, cache headers, takedown page.
- Done when: the public URL works from a clean browser profile, and the network tab shows chunks served from the
  CDN cache on a second visit.

**M7: Stretch**
- Mac OS 7.5, Windows 3.1, Mac OS X 10.4, NeXTSTEP, then try XP. Fallbacks (7.4) for whatever can't run.

---

## 9. Performance budgets
- Launcher (no machine running): under 200 KB of JavaScript, first paint under 1 s.
- Per machine: the emulator's .wasm loads only when that machine is chosen.
- First boot (cold cache, decent connection): System 1 < 5 s; Mac OS 8 / Windows 98 < 15 s; from a saved state < 3 s.
- Memory: one machine at a time; after `destroy`, memory returns close to the launcher's baseline.

## 10. Testing
- Unit tests for the chunk store and manifests (pure TypeScript, Vitest).
- A Playwright smoke test per system: open the launcher, power on, wait for a known pixel pattern or a frame count,
  take a screenshot. Run it locally with the user's own images; CI runs only the systems that are hosted.
- Manual checklist per release: audio starts, keyboard capture and release, mouse, full screen, reset disk, switching
  back and forth five times.

## 11. Conventions (from the user's setup)
- pnpm for JavaScript, uv for any Python tooling. Never npm/yarn/pip.
- Strict TypeScript; typecheck before saying anything is done.
- Conventional Commits (feat:, fix:, docs:, refactor:, test:, chore:).
- Before large changes, propose a short plan and wait for an OK. Explain non-obvious decisions in a sentence or two
  and name the concept.
- Prove things work: run the check/test command and show the result.
- If a fix fails twice, stop and summarise what was tried.
- Never commit secrets, disk images or ROMs.

## 12. Open questions and risks
- **Legal (biggest):** which systems can be hosted publicly at all (D2). Decide before M6.
- **XP in a browser** may be too slow or not boot reliably. Decide after M1 whether it's real, video or recreation.
- **Mac OS X 10.4** is heavy (PowerPC emulation); may need to stay a stretch goal.
- **Licence compatibility** between emulators (GPL) and our code: keep emulators as separate, clearly licensed
  files; publish their sources.
- **Cost:** R2 storage and bandwidth for hundreds of MB per system. Check Cloudflare's current pricing before M6;
  chunking and caching keep repeat traffic low.

---

## 13. First message to paste into the new chat

> Read HANDBOOK.md in this folder completely. This is a new project; offer the `new-project` skill to scaffold it,
> then do M0 and M1 from section 8. In M1, resolve every "(verify)" item and write the answers to
> docs/RESEARCH.md, then come back to me with a recommendation for decisions D1-D5 (section 3) before building
> anything in M2.
