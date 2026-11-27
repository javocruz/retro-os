# Third-party software

Every emulator, firmware and guest system this project ships or frames. Update this file whenever one is added
or its version changes.

## Shipped by us

| Component                                          | Version                                                                                 | Licence      | Source                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- | ------------ | --------------------------------------------------------------------------------------------------- |
| v86                                                | 0.5.476 (npm, commit 9457e7a)                                                           | BSD-2-Clause | https://github.com/copy/v86                                                                         |
| SeaBIOS (`seabios.bin`)                            | from v86 commit 9457e7a2f6890f3133bb6ac0f749e588f63c4c36                                | LGPL-3.0     | https://www.seabios.org, https://github.com/copy/v86/tree/master/bios                               |
| VGABIOS (`vgabios.bin`)                            | from the same commit                                                                    | LGPL-2.1     | https://github.com/copy/v86/tree/master/bios                                                        |
| FreeDOS boot floppy (`freedos722.img`)             | sha256 8ecc7604…ff12                                                                    | GPL-2.0      | https://www.freedos.org                                                                             |
| KolibriOS boot floppy (`kolibri.img`)              | sha256 f3ec74d5…1be5                                                                    | GPL-2.0      | https://kolibrios.org                                                                               |
| React, React DOM                                   | 19.x                                                                                    | MIT          | https://react.dev                                                                                   |
| Pixelify Sans (`public/fonts/pixelify-sans.woff2`) | 1.000 (google/fonts, Latin subset); licence text in `public/fonts/OFL-PixelifySans.txt` | SIL OFL 1.1  | https://github.com/eifetx/Pixelify-Sans, https://github.com/google/fonts/tree/main/ofl/pixelifysans |

The BIOS files are LGPL: their source is at the links above, and their licence text ships next to them
(`public/emulators/v86/COPYING.LESSER`). The Docker image also contains nginx (BSD-2-Clause,
https://nginx.org) as its web server.

TestOS's own code is MIT (see `LICENSE`).

## Framed, not shipped

| Component                            | Licence    | Notes                                                                                                                               |
| ------------------------------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Infinite Mac (infinitemac.org/embed) | Apache-2.0 | Runs Snow, Mini vMac, Basilisk II, SheepShaver, Previous, DingusPPC, PearPC (GPL/MIT per core). We do not redistribute any of them. |
