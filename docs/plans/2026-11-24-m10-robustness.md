# M10 Robustness (handoff, 2026-11-24)

## Goal

Build roadmap M10 (docs/plans/2026-11-23-retroos-roadmap.md): every failure (offline, Infinite Mac down, storage
full, corrupt state, frozen guest, wrong file) ends in a clear, recoverable message with an e2e test.

## Done

- PRs #1 to #4 (M8, security, M9, TestOS rename) merged into `main` with merge commits (2026-11-24). `main` is
  identical to the old top branch. The four merged branches still exist locally and on GitHub: deleting them
  was blocked by the permission classifier, so the owner deletes them (or allows it).
- Upstream v86 fix copy/v86#1681 was **closed by the maintainer**: v86 does not accept AI-written PRs or issues
  (README "Generative AI"). `releaseAudio()` in src/machines/v86.ts stays for good; the old "wait for the npm
  release" step is dropped. Issue copy/v86#1680 is still open; only the owner, writing it themself, should follow up.
- Branch `feat/m10-robustness` (not pushed, no PR yet), three commits, each by a `worker` subagent:
  - c89b391 10.6 versioned metadata (src/storage/migrate.ts; images v2, states v1) + 10.1 storage manager
    (src/storage/quota.ts, Storage dialog src/launcher/StorageContent.tsx, LRU eviction of states only).
  - 4452db8 10.5 pause in background (MachineView `visibilitychange`; embed `auto_pause=true`), 10.4 watchdog
    (src/launcher/watchdog.ts, v86 `get_instruction_counter`; idle FreeDOS/KolibriOS verified not to trip it),
    10.3 Infinite Mac health (offline, HEAD probe of /embed, 20 s soft / 5 min hard timeouts). CSP connect-src
    now allows infinitemac.org.
  - 1a2e1fb 10.2 disk formats (src/storage/disk-format.ts: ISO, VHD, VDI, VMDK, QCOW, MBR) and ISOs boot in v86's
    cdrom drive (`boot_order` 0x123).
- Roadmap M10 section has status lines for 10.1 to 10.7 (uncommitted, see below).
- Proof so far: `make check` passes (160 unit tests, 18 files); `make budgets` passes (launcher JS 85.7 of 90 KB:
  close to the limit). Workers reported `make smoke` 37 passed / 2 skipped (EMBED) and the three new specs green
  in Chromium, Firefox and WebKit. A full `ALL_BROWSERS=1` smoke run: 101 passed, 15 skipped, 1 failed in WebKit (item 10).
- Review fixes (second commit on the branch, `fix: address review of M10 robustness`), items 1 to 10:
  1. Probe rejection no longer fails a boot; it only turns the soft-timeout "busy" label into "can't be reached"
     (also when it rejects after the soft timeout). `?debug=short-timeouts` (test builds) shortens the timers.
  2. `failed` guard and listener removal in the Infinite Mac adapter; `destroy()` runs the cleanup; an aborted
     signal stops `boot` before it builds anything.
  3. Storage dialog disables Delete for the running PC's disk image ("Power off X first.").
  4. Per-system `navigator.locks` around save, remove and touch (opfs.ts `withStorageLock`); touch re-reads
     inside the lock and skips when the state's `savedAt` changed or the file is gone.
  5. `makeRoom` keeps metadata-less states modified under 10 minutes ago (`StoredItem.modifiedAt`).
  6. Re-picking an image subtracts the stored copy's size (`netBytes`); a failed replace keeps the old image.
  7. ISO sizes that are a multiple of 512 but not 2048 warn instead of blocking.
  8. `.iso` without CD001 says it isn't an ISO 9660 image (UDF/HFS-only unsupported).
  9. The frozen-machine prompt takes focus when it appears.
  10. WebKit: its ephemeral test sessions refuse OPFS, so the app (correctly) says it can't keep the image and
      never reaches the space check; the smoke test now expects that message there instead of the space note.
- Second review fixes (`fix: release input for dialogs; recheck probe; lock orphan cleanup`):
  1. Opening a dialog releases the guest's keyboard (`Stage` `inputBlocked`), so Esc and Tab work in About,
     Legal and Storage while a PC runs; smoke-tested.
  2. Infinite Mac: a slow boot runs a fresh probe (10 s timeout, `probeTimeoutMs`) and fails as "can't be
     reached" only if that fails too; otherwise the busy label stays and the hard timer decides.
  3. `makeRoom` removes orphans through `removeIfOrphan`, which re-checks metadata and age under the lock.
  4. `peek` deletes a mismatched state only after re-reading its metadata under the lock.
  5. A failed image replace keeps the old copy's info and says it will be used next visit.

## In progress

Nothing: the review findings are all fixed (see Done). Re-run the `reviewer` subagent on the fixes.

## Next steps

1. Run the `reviewer` subagent again on the fixes.
2. Push `feat/m10-robustness`, open the PR to `main`, check CI, bind it with the ccd_pr tools.
3. Owner decisions still open: delete the four merged branches; branch protection for `main` and secret
   scanning (repository settings, need the owner's OK); send the Infinite Mac courtesy email (Gmail draft)
   before any public launch (M13).
4. Then M11 Testing depth (roadmap).

## Gotchas found

- Stacked PRs: merge with merge commits, not squash, or later PRs carry duplicate commits and conflict.
- Cross-origin isolation (COEP require-corp) makes a no-cors fetch reject unless the response has
  `Cross-Origin-Resource-Policy: cross-origin`. infinitemac.org's `/favicon.ico` lacks it; `/embed` has it.
- infinitemac.org/embed-docs is rendered client-side, so web fetches see nothing; read the source on GitHub
  instead (`gh api repos/mihaip/infinite-mac/contents/src/embed-types.ts`, `src/defs/run-def.ts`).
- Test-only switches now include `?debug=freeze` (stops v86 behind the UI; shortens the watchdog).
- Launcher JS is at 85.7 of 90 KB gzip; the next feature may need code splitting (e.g. lazy-load the Storage
  dialog) or a deliberate budget change.

## Uncommitted

docs/plans/2026-11-23-retroos-roadmap.md (M10 status lines) and this file; commit both with the fixes or on
their own as `docs: M10 status and handoff`.

## Status (2026-11-24, end of session)

PR javocruz/retro-os#9 is open from `feat/m10-robustness` (two review rounds fixed; local `make check` and all-browser smoke green). Next: CI green, then the owner merges; then M11.
