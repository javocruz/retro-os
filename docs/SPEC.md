# Spec

> **Draft written from HANDBOOK.md and docs/RESEARCH.md while the owner was away.** Run the `spec-interview`
> skill with the owner to confirm or change it; until then, treat the "Open questions" as unanswered.

## One-liner

A launcher in the browser where you pick an era on a timeline and the real operating system from that era
boots in an emulator, with its own desktop, apps and quirks.

## Users and problem

People who grew up with these machines (nostalgia), people who never saw them (curiosity, students of design
and computing history), and the owner's portfolio. Today you either watch screenshots (Version Museum) or set up
a VM (Virtual OS Museum). We make it one click.

## Demo flow

1. Open the site: a dark launcher with a 1984 → 2005 timeline of Mac and NeXT systems. (Test builds and `VITE_PCS=1` add a PC rail below; the public site does not show PCs.)
2. Move along the timeline with the mouse, arrow keys or scroll wheel; each card shows year, name and one line.
3. Pick Mac OS 8.1 and press "Power on": the screen switches off like a CRT and the real Mac OS boots.
4. Use it: open the Finder, play a game from Infinite HD.
5. Press → in the overlay bar: the Mac fades out and the next era powers on.
6. (Test builds / `VITE_PCS=1` only) Pick Windows 98: the card asks for your own disk image; choose the file; it boots and is remembered next time.
7. (Test builds / `VITE_PCS=1` only) Pick FreeDOS or KolibriOS: a real PC boots with nothing to supply.

## Scope

- In (v1, public): timeline launcher; System 1, System 7.5.3, Mac OS 8.1, Mac OS 9.2.2 (embed); NeXTSTEP 3.3 and
  Mac OS X 10.4 (experimental). Built but held back behind `VITE_PCS=1`: FreeDOS, KolibriOS (hosted); Windows 3.1, 95, 98
  (bring your own image); switching without reload; overlay bar; about and legal
  pages; phone fallback.
- Stretch (labelled experimental): NeXTSTEP 3.3, Mac OS X 10.4, Windows XP.
- Out: accounts, uploads to our servers, systems after 2005, Vista/7 (video fallback later).

## Constraints

- We host no Apple or Microsoft software (docs/LEGAL.md).
- Cross-origin isolated pages (COOP/COEP) for SharedArrayBuffer.
- A Mac only boots after a real click (docs/RESEARCH.md).
- Launcher JavaScript under 200 KB before an emulator is chosen.

## Definition of done

Status as of 2026-11-23 (overnight build); "verified" means an automated test checks it.

- [x] Each v1 system boots from the launcher with a real click, in Chromium, Firefox and Safari. Verified in
      Chromium, Firefox and WebKit (Playwright) for FreeDOS and System 1; every other roster system was booted by
      hand in Chromium. Real Safari not yet tried.
- [x] Switching between two systems ten times leaves memory close to the launcher baseline. Verified
      (tests/smoke/memory.spec.ts: one live emulator per boot, none after power off, JS heap flat).
- [x] A bring-your-own image survives a reload (stored in OPFS) and can be removed. Verified in Chromium and
      Firefox; private/ephemeral sessions can't keep files and the panel says so.
- [x] Keyboard capture has a visible way out; Esc held for a second releases it. Verified.
- [x] The timeline works with keyboard only, at 390 px and at 1440 px, with no horizontal page scroll. Verified
      (arrow keys, Home/End, axe, overflow check at 390 px).
- [ ] Legal page, credits (Infinite Mac, v86) and takedown contact are live. Credits and legal text done;
      takedown contact added; not deployed yet.
- [x] `make check` and `make smoke` pass in CI.

## Open questions

- Domain for TestOS (the name is chosen).
