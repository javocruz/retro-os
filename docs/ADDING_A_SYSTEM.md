# Adding a system

Every system on the timeline is one entry in [`src/systems.ts`](../src/systems.ts), typed by `SystemSpec` in
[`src/machines/types.ts`](../src/machines/types.ts). The launcher, the storage and the tests pick it up from there.
Most systems need no new code.

## 1. Pick how it's distributed

| `distribution`       | Use it for                                                            | Who supplies the disk                         |
| -------------------- | --------------------------------------------------------------------- | --------------------------------------------- |
| `hosted-free`        | Freely redistributable systems (GPL, BSD, public domain, …)           | This project, from `public/free-images/`      |
| `bring-your-own`     | Anything copyrighted, or anything whose licence you aren't sure about | The visitor, from their own computer          |
| `infinite-mac-embed` | A system Infinite Mac already offers                                  | Infinite Mac (we pass its disk name in a URL) |

If you're not sure the licence allows redistribution, it's `bring-your-own`. Pull requests that host or link to
copyrighted system images will be closed (see [LEGAL.md](LEGAL.md)).

## 2. A free PC system (v86)

1. **Add the image to the download list.** In the [`Makefile`](../Makefile), append `name.img=<sha256>` to
   `FREE_IMAGES`. `make images` downloads from `https://i.copy.sh/` (v86's image host) by default; if your image
   lives elsewhere, extend the `images` target to take a URL per image. Never commit the image itself:
   `.gitignore` blocks `*.img`.
2. **Add the entry** to `SYSTEMS`:

   ```ts
   {
     id: "myos",                      // stable: used in URLs (?system=myos) and storage keys
     name: "MyOS 1.0",
     year: 1999,                      // the timeline runs 1984 to 2009
     family: "pc",                    // "pc" and "windows" sit below the line; "mac" and "next" above
     engine: {
       kind: "v86",
       memoryMb: 64,
       vgaMemoryMb: 8,
       drive: "fda",                  // "fda" floppy, "hda" hard disk, "cdrom"
       image: { url: "/free-images/myos.img", size: 1474560 },  // size in bytes, exactly
       acpi: false,
       desktopWhen: { graphics: true },  // or { text: "C:\\>" }: how the boot timeline knows it's usable
     },
     distribution: "hosted-free",
     notes: "One line for the card, in your own words.",
     tryThis: ["Three things", "to try once", "it's running."],
     weight: "light",                 // "medium" / "heavy" warn before a slow boot
   },
   ```

3. **Credit it** in [`THIRD_PARTY.md`](THIRD_PARTY.md) (version, sha256, licence, source link) and in the
   "What we host" table in [`LEGAL.md`](LEGAL.md).
4. `make images && make dev`, pick it, press Power on. Then `make check` and `make smoke`.

## 3. A bring-your-own system

Same entry, without `engine.image`, with `distribution: "bring-your-own"` and a `byoHint` telling visitors
which file to pick ("A hard-disk image (.img) with … installed, made from your own install disc."). Visitors can
also pick an `.iso`, which boots in the CD-ROM drive.

## 4. An Infinite Mac system

Use `engine.kind: "infinite-mac"` with Infinite Mac's own disk name (as its `disk=` URL parameter spells it),
the guest screen size, and whether to attach Infinite HD. Don't pass a screen size to the embed URL: it turns
off embed mode (see AGENTS.md). Test with `EMBED=1 pnpm exec playwright test tests/smoke`.

## 5. A new emulator

Write an adapter that implements `Machine` (boot, pause, resume, destroy, input capture, volume, and optionally
`saveState` and `progressCounter`), add a new `engine.kind` to the `Engine` type, and add a case for it in
`createMachine` ([`src/machines/index.ts`](../src/machines/index.ts)). `destroy()` must free everything: the leak test (`tests/smoke/memory.spec.ts`) boots and
leaves machines repeatedly and fails if memory or emulators pile up. Add the emulator to `THIRD_PARTY.md`
with its licence; GPL cores must ship with a link to their source.
