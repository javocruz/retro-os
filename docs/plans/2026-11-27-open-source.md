# Open-source release

Status: in progress (2026-11-27), branch `feat/open-source`. Licence: MIT (owner approved). Runs alongside the website work (M13); see "Lanes" so the two don't collide.

## Goal

Make github.com/javocruz/retro-os a public open-source repo that a stranger can clone, run, self-host and
contribute to, with no legal or privacy surprises.

## Audit (2026-11-27)

- Repo is **private**, **no licence**, `package.json` has `"private": true` and no `license` field.
- History (51 commits): no secrets, no blobs over 1 MB, author emails are GitHub noreply only.
- Tracked third-party binaries: `public/emulators/v86/{seabios,vgabios}.bin` (LGPL, COPYING.LESSER present).
  Disk images and ROMs are gitignored; `research/` (infinite-mac, v86 clones) is gitignored.
- Agent files are tracked: AGENTS.md, CLAUDE.md (imports `~/.claude/personal-notes.md`), `.claude/`,
  `docs/agent/`, `docs/plans/` (handoffs written to "you"/"the owner").

## Lanes

- **This work owns:** LICENSE, NOTICE, README.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, SECURITY.md,
  CHANGELOG.md, `.github/ISSUE_TEMPLATE/`, `.github/pull_request_template.md`, `docs/SELF_HOSTING.md`,
  `package.json` `license` field only.
- **Website agent owns:** `src/**`, `index.html`, `vite.config.ts`, `public/_headers`, deploy workflows, domain.
- Shared: README's "Deploy" section links to the website agent's deploy doc instead of duplicating it.
- Work on its own branch from `main` (`feat/open-source`), in a worktree, not on `feat/m11-testing`.

## Steps

1. **Licence (owner decides).** Recommended: MIT. It is compatible with v86 (BSD-2), the bundled LGPL BIOSes,
   and the GPL-2.0 Mac cores M14 might bundle (Apache-2.0 is not GPL-2.0-only compatible). Add LICENSE, set
   `"license"` in package.json (keep `"private": true`; it only blocks npm publishing), add a NOTICE section to
   docs/THIRD_PARTY.md for the shipped BIOS binaries.
2. **Public-readiness sweep.** Read HANDBOOK, docs/plans, docs/RESEARCH, LEGAL for anything personal or
   that reads as instructions to obtain Apple/Microsoft software. Drop the personal-notes import from CLAUDE.md.
   Decide what stays of the agent files (recommended: keep AGENTS.md, `.claude/skills`, `docs/agent` as a
   documented "working with AI agents" setup; move handoff-style plans to an archive or reword them).
3. **README for strangers.** What it is, screenshot/GIF, feature list, quick start, architecture in one diagram
   (launcher → `Machine` → v86 / Infinite Mac embed), what is and isn't hosted, link to the live site,
   licence and credits (v86, Infinite Mac, FreeDOS, KolibriOS).
4. **Contributor docs.** CONTRIBUTING.md (setup via .npmrc Node pin, `make check`/`make smoke`, branch + PR
   flow, the hard rules: no ROMs/disk images, no Apple/Microsoft trademarks, keep `retroos` identifiers),
   CODE_OF_CONDUCT.md (Contributor Covenant 2.1), check SECURITY.md has a real contact (GitHub private
   vulnerability reporting), issue templates (bug / system request / feature), PR template with the checklist.
5. **Self-hosting guide.** `docs/SELF_HOSTING.md`: any static host works if it sends COOP/COEP; ready snippets
   for Cloudflare Pages (`_headers`, already there), Netlify, nginx, Caddy; plus a test that the headers are
   right (`crossOriginIsolated` in the console). Optional: a tiny Dockerfile (nginx + headers).
6. **CI safe for forks.** ci.yml already uses read-only permissions with pinned actions; confirm fork PRs get no
   secrets, and that scheduled jobs (M11 canary/soak) are guarded with `if: github.repository ==
'javocruz/retro-os'` so forks don't open issues or burn minutes.
7. **Upstream courtesy before going public.** The note to Infinite Mac's maintainer (M13.4 gate) and the v86
   #1680 follow-up; the repo makes the embed use visible even before the site launches.
8. **Flip to public (owner action).** Owner confirms, then: visibility public, description + topics,
   branch protection on `main` (CI required, PR review), private vulnerability reporting on, Discussions
   optional, `good first issue` labels with 3-5 seeded issues (e.g. 12.3 screenshot button, 12.5 guide).
9. **First release.** CHANGELOG.md from the milestone history, tag `v0.1.0`, GitHub release notes.

## Done when

A clean clone on a fresh machine runs `pnpm install && make images && make dev` from the README alone,
`make check` passes, the repo is public with a licence, and the self-hosting guide's headers check passes on
at least one host.

## Done (2026-11-27)

- Steps 1-6 and 9 (files): LICENSE (MIT), package.json metadata, README rewrite with fresh screenshots,
  CONTRIBUTING, CODE_OF_CONDUCT (Contributor Covenant 2.1), SECURITY (GitHub private reporting first),
  issue/PR templates, docs/ADDING_A_SYSTEM.md, docs/SELF_HOSTING.md, CHANGELOG (0.1.0), THIRD_PARTY notes.
- Dockerfile + `scripts/headers-to-nginx.mjs`: nginx config generated from `dist/_headers`, so self-hosters send
  the production headers. CI `docker` job builds it and checks the headers. Verified locally: headers match,
  `crossOriginIsolated` is true, FreeDOS boots, smoke tests pass except the 6 that need a test build or local
  files (listed in SELF_HOSTING.md).
- CLAUDE.md no longer imports personal notes; the owner's checkout keeps them in the gitignored CLAUDE.local.md.

## Waiting on the owner

- Step 7: send the Infinite Mac courtesy note (Gmail draft) before the repo goes public.
- Step 8: flip visibility, enable private vulnerability reporting, branch protection, labels, seed issues.
- Tag `v0.1.0` and publish the release after merge.
- Launch post (Show HN): draft prepared, posting is the owner's (needs their HN account). Best after the
  public site is live, since HN readers click the demo first.
- SECURITY.md and LEGAL.md (and the Legal dialog) publish the owner's personal email; consider a project alias.

## Handoff (2026-11-27, end of session 1)

**Goal:** merge PR #10 (https://github.com/javocruz/retro-os/pull/10) and make the repo public. Before that,
the owner wants an Apple-flavoured launcher look ("a new OS version"), and their Gmail removed.

**Owner decisions (2026-11-27):** skip the Infinite Mac courtesy note; remove the personal Gmail everywhere;
merge and go public **after** the redesign.

**In progress:** nothing half-done. Branch `feat/open-source` (worktree `.claude/worktrees/open-source`) is
committed and pushed at cb31f7d; `make check` passed.

**Next steps (in order, each waits on the owner's answers below):**

1. Remove the Gmail: `SECURITY.md` (GitHub private reporting only), `docs/LEGAL.md` "Takedown",
   `src/launcher/Dialogs.tsx` `TAKEDOWN_EMAIL`, `CODE_OF_CONDUCT.md` (points at LEGAL), `.github/ISSUE_TEMPLATE/config.yml`.
   Needs a replacement takedown contact (project alias, or a GitHub issue form).
2. Launcher redesign: an original "Platinum-inspired" theme (grey bevels, striped title bars, a freely
   licensed pixel font) drawn in our own CSS/SVG, branded as a TestOS version. Plan it, get the owner's OK,
   then delegate to the `worker` subagent. Coordinate with the website agent: `src/**` is their lane.
3. Run the `reviewer` subagent on the branch(es), then merge PR #10.
4. Make public: `gh repo edit javocruz/retro-os --visibility public --accept-visibility-change-consequences`,
   enable private vulnerability reporting, branch protection on main, description/topics, tag + release v0.1.0.
5. Show HN: draft is in the session-1 reply; owner posts it from their account once the site is live.

**Gotchas found:**

- The only "Mac assets we already have" are in `research/infinite-mac` (gitignored clone): Platinum button
  PNGs (`src/Images/Platinum*.png`), `Art/*.acorn`, `src/Fonts`. They are Apple-derived; copying them into a
  public MIT repo breaks AGENTS.md (no Apple trademarks/logos in our branding) and LEGAL.md. Recreate the
  style originally instead.
- Build `dist/` only after `make images`, or the free PCs hang at "Booting from Floppy" (images missing).
- 6 smoke tests fail against any production build by design (need `VITE_TEST_HOOKS=1` or local files).

## Session 2 (2026-11-27)

- Owner answers: takedown contact = GitHub issue form; redesign = Platinum-inspired, plan first.
- Done: Gmail removed from the tree (`takedown.yml` issue form, `TAKEDOWN_URL` in Dialogs.tsx, SECURITY,
  LEGAL, CODE_OF_CONDUCT, issue config, smoke test); `takedown` label created; `make check` and the demo-flow
  smoke test pass. Commit 5751e9e.
- Open: the email is still in `main`'s history (08727fb, 8260f6e). Going public exposes it unless history is
  rewritten (owner decides).
- Redesign plan: docs/plans/2026-11-27-launcher-theme.md, waiting on the owner's OK.
- Owner accepted the email staying in old history (no rewrite).
- Theme built on `feat/launcher-theme`, PR #11 (reviewer: mergeable; fixes applied). After it merges: rebase
  PR #10, set README's `docs/screenshots/readme-launcher.png` from the new `launcher-1440.png`, then go public.

## Handoff (2026-11-27, end of session 2)

**Goal:** merge PR #10 (https://github.com/javocruz/retro-os/pull/10), then make the repo public when the
owner says "go public".

**Done (verified):**

- PR #11 merged to main: TestOS 1 launcher theme, Windows held back (hidden unless `VITE_WINDOWS=1`; test
  builds keep it), picking another system while one runs saves and closes it. `make check` passed (184 tests)
  and `make smoke` gave 40 passed, 2 skipped.
- PR #10 rebased onto that main, README screenshot refreshed, `make check` passed, force-pushed at e22d5a3.
- Owner decisions: takedown contact = GitHub issue form; personal email stays in old history (no rewrite).

**In progress:** nothing half-done. Working tree clean.

**Next steps:**

1. Copy: Windows is now "future version". Update README (feature list / systems), the Legal dialog
   (`LegalContent` in src/launcher/Dialogs.tsx: "Windows runs only from a disk image you supply") and
   About copy if it promises Windows. Re-shoot `docs/screenshots/readme-launcher.png` without Windows:
   the screenshot test runs a test build, which shows Windows, so take it from a normal build instead.
2. Wait for PR #10 CI, run the `reviewer` subagent on it, merge (the owner already said "merge").
3. Only on the owner's "go public": `gh repo edit javocruz/retro-os --visibility public
--accept-visibility-change-consequences`, private vulnerability reporting, branch protection on main,
   description/topics, tag + release v0.1.0.
4. Show HN is the owner's, after the site is live.

**Gotchas found:**

- Auto-merge is off on this repo; merge by hand once checks pass.
- Test builds (`VITE_TEST_HOOKS=1`) and Vitest show Windows; `make dev` and production don't.
- A `make dev` server from the `launcher-theme` worktree may still be running on :5173; stop it before
  starting another.
- The "Prerender flash and wallpaper" session works in a different repo. It said the owner chose real Apple
  assets for a /mac recreation there; those must never ship in this public MIT repo.
