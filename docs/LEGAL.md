# Legal

Not legal advice: a record of what this project hosts, what it doesn't, and why. Based on HANDBOOK section 5
and the findings in docs/RESEARCH.md.

## What we host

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

The launcher links to a takedown page with a contact address and the promise to remove anything on request,
like the Virtual OS Museum. Contact: javiercruzvill123@gmail.com (in the Legal dialog, `TAKEDOWN_EMAIL` in
src/launcher/Dialogs.tsx).

## Before launch

- [x] Contact address for takedowns.
- [ ] Courtesy note to Infinite Mac's maintainer about embedding at our expected traffic. Drafted in the
      owner's Gmail (no recipient yet); not sent.
- [x] Visible credit to Infinite Mac and v86 in the launcher (About panel and each system's panel).
