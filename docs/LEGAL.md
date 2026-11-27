# Legal

Not legal advice: a record of what this project hosts, what it doesn't, and why. Based on HANDBOOK section 5
and the findings in docs/RESEARCH.md.

## What we host

The public site hosts only our launcher code. The rows below the first are served only by builds with PCs on
(`VITE_PCS=1`, test builds, self-hosters who opt in); the public build leaves them out (`make budgets` checks).

| Thing                    | Licence      | Notes                                      |
| ------------------------ | ------------ | ------------------------------------------ |
| Our launcher code        | ours         |                                            |
| v86 emulator (JS + WASM) | BSD-2-Clause | bundled from npm                           |
| SeaBIOS + VGABIOS        | LGPL         | `public/emulators/v86/`, licence alongside |
| FreeDOS boot floppy      | GPL-2.0      | source: https://www.freedos.org            |
| KolibriOS boot floppy    | GPL-2.0      | source: https://kolibrios.org              |

## What we never host

- Apple ROMs or Apple system software (any version).
- Microsoft system software (any version), product keys or activation workarounds.
- Disk images or ROMs of any kind in git (`.gitignore` blocks them).

## How each family runs

| Family                                   | How                                                                                                               | Who hosts the OS                 |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Classic Mac OS, early Mac OS X, NeXTSTEP | Framed from Infinite Mac's public embed (infinitemac.org)                                                         | Infinite Mac                     |
| Windows                                  | Bring your own disk image: the visitor picks a file; it is stored only in their browser (OPFS) and never uploaded | The visitor, from media they own |
| FreeDOS, KolibriOS                       | Hosted by us                                                                                                      | us (free software)               |

## Trademarks

- The project's name, logo and domain must not contain "Mac", "Apple", "Windows", "Microsoft" or "NeXT".
- Systems are named on their cards (that is what they are), but we use no Apple or Microsoft logos in our own UI.
- Inside an emulator the real OS shows its own branding; that is expected.

## Takedown

The Legal dialog promises to remove anything on request, like the Virtual OS Museum, and links to the
[takedown request form](https://github.com/javocruz/retro-os/issues/new?template=takedown.yml) (a GitHub issue form; `TAKEDOWN_URL` in src/launcher/Dialogs.tsx). Requests are
public issues, so the form asks people to leave out private details.

## Before launch

- [x] Takedown request form.
- [x] Courtesy note to Infinite Mac's maintainer: skipped by the owner's decision (2026-11-27).
- [x] Visible credit to Infinite Mac and v86 in the launcher (About panel and each system's panel).
