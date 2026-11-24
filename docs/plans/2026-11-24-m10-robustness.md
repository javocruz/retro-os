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

## In progress

The `reviewer` subagent reviewed the branch. Fix these before opening the PR (decisions already made):

1. **Probe kills healthy Mac boots** (src/machines/infinite-mac.ts, `defaultProbe` / `probe(...).catch` in
   `boot`). A probe rejection must not fail the boot. Record it, and use it only when the soft timeout fires:
   probe failed and no `emulator_loaded` yet → fail with the "can't be reached" message; otherwise show the
   "busy" label. Offline still fails fast. Add a test-build switch for short timeouts so the "Infinite Mac down"
   smoke test doesn't wait 20 s. Unit test: probe rejects but `emulator_loaded` arrives → boot succeeds.
2. **Messages after `fail` reach the UI** (same file, `#onMessage`): ignore messages once failed (guard), and
   remove the listener. Also call the settle/cleanup in `destroy()` and check `signal?.aborted` at the top of `boot`.
3. **Deleting the running PC's disk reboots it** (Launcher.tsx `storageDeleted`, StorageContent `remove`): while
   that system is powered, disable Delete for its image with a note ("Power off … first"). Smoke test it.
4. **`touch()` races save/remove across tabs** (image-store.ts `touch`, state-store.ts `#touch`): wrap save,
   remove and touch per system id in `navigator.locks.request("retroos:storage:<id>", …)` when available
   (fallback: run directly; tests run in node). Inside touch, re-read and write only if the file still exists and
   `savedAt` is unchanged.
5. **Eviction can delete another tab's in-flight save** (state-store.ts `makeRoom`): don't evict orphan states
   whose file `lastModified` is under 10 minutes old.
6. **Re-picking an image on a full quota** (Launcher.tsx `pickImage`): subtract the existing stored image's size
   from the need. In `ImageStore.save`'s catch, don't remove the data file when previous metadata exists.
7. **ISO size rule** (image-store.ts `checkImage`): a multiple of 512 but not 2048 → warn, not block.
8. **`.iso` without CD001**: message says it isn't an ISO 9660 CD image (UDF/HFS-only discs aren't supported),
   not "damaged".
9. Minor: move focus to the frozen-machine prompt when it appears.
10. **WebKit smoke failure:** the full `ALL_BROWSERS=1` run gave 101 passed, 15 skipped, 1 failed:
    `[webkit] tests/smoke/storage.spec.ts:84` "a full browser says so, and the disk image still boots this
    visit". It was never run in WebKit by its worker. Reproduce with
    `ALL_BROWSERS=1 pnpm exec playwright test tests/smoke/storage.spec.ts --project=webkit` and fix (or skip
    in WebKit with a stated reason, e.g. if WebKit's ephemeral test context refuses OPFS).

## Next steps

1. Brief one `worker` with items 1 to 10 above (files named there; definition of done: unit + smoke tests for
   1, 2, 3, 5, 6; `make fmt`, `make check`, `make smoke`, `ALL_BROWSERS=1 pnpm exec playwright test tests/smoke`).
2. Review its diff; run the `reviewer` subagent again on the fixes.
3. Push `feat/m10-robustness`, open the PR to `main`, check CI, bind it with the ccd_pr tools.
4. Owner decisions still open: delete the four merged branches; branch protection for `main` and secret
   scanning (repository settings, need the owner's OK); send the Infinite Mac courtesy email (Gmail draft)
   before any public launch (M13).
5. Then M11 Testing depth (roadmap).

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
