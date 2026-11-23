import type { SystemSpec } from "./machines/types";

/**
 * The roster (HANDBOOK 4). Macs and NeXT run through Infinite Mac's embed, so we host no Apple code;
 * Windows is bring-your-own-image on v86; FreeDOS and KolibriOS are freely licensed and hosted by us so
 * every visitor can try a real PC without supplying anything.
 */
export const SYSTEMS: readonly SystemSpec[] = [
  {
    id: "system-1",
    name: "System 1",
    year: 1984,
    family: "mac",
    engine: {
      kind: "infinite-mac",
      disk: "System 1.0",
      screen: { width: 512, height: 342 },
      infiniteHd: false,
    },
    distribution: "infinite-mac-embed",
    notes: "The first popular graphical desktop: one floppy, 128 KB of RAM, no colour.",
    weight: "light",
  },
  {
    id: "macos-7.5.3",
    name: "System 7.5.3",
    year: 1996,
    family: "mac",
    engine: {
      kind: "infinite-mac",
      disk: "System 7.5.3",
      screen: { width: 640, height: 480 },
      infiniteHd: true,
    },
    distribution: "infinite-mac-embed",
    notes: "Classic Mac at its most common, and the version Apple gave away as a free update.",
    weight: "medium",
  },
  {
    id: "macos-8.1",
    name: "Mac OS 8.1",
    year: 1998,
    family: "mac",
    engine: {
      kind: "infinite-mac",
      disk: "Mac OS 8.1",
      screen: { width: 800, height: 600 },
      infiniteHd: true,
    },
    distribution: "infinite-mac-embed",
    notes: "The grey Platinum look, multithreaded Finder and HFS+.",
    weight: "medium",
  },
  {
    id: "macos-9.2.2",
    name: "Mac OS 9.2.2",
    year: 2001,
    family: "mac",
    engine: {
      kind: "infinite-mac",
      disk: "Mac OS 9.2.2",
      screen: { width: 800, height: 600 },
      infiniteHd: true,
    },
    distribution: "infinite-mac-embed",
    notes: "The last classic Mac OS, on an emulated PowerPC G3.",
    weight: "medium",
  },
  {
    id: "nextstep-3.3",
    name: "NeXTSTEP 3.3",
    year: 1994,
    family: "next",
    engine: {
      kind: "infinite-mac",
      disk: "NeXTSTEP 3.3",
      screen: { width: 1120, height: 832 },
      infiniteHd: false,
    },
    distribution: "infinite-mac-embed",
    notes: "The system the web was invented on, and the foundation of Mac OS X.",
    weight: "heavy",
    caveat: "Large screen and a slow emulated 68040: give it a minute.",
  },
  {
    id: "macosx-10.4",
    name: "Mac OS X 10.4 Tiger",
    year: 2005,
    family: "mac",
    engine: {
      kind: "infinite-mac",
      disk: "Mac OS X 10.4 - Tiger",
      screen: { width: 1024, height: 768 },
      infiniteHd: false,
    },
    distribution: "infinite-mac-embed",
    notes: "Aqua at its peak: pinstripes, Dashboard and Spotlight.",
    weight: "heavy",
    caveat: "Experimental: PowerPC emulation in a browser is slow; booting takes minutes.",
  },
  {
    id: "freedos",
    name: "FreeDOS",
    year: 1994,
    family: "pc",
    engine: {
      kind: "v86",
      memoryMb: 32,
      vgaMemoryMb: 2,
      drive: "fda",
      image: { url: "/free-images/freedos722.img", size: 737280 },
      acpi: false,
    },
    distribution: "hosted-free",
    notes: "An open-source DOS, started in 1994 when Microsoft announced the end of MS-DOS.",
    weight: "light",
  },
  {
    id: "windows-3.1",
    name: "Windows 3.1",
    year: 1992,
    family: "windows",
    engine: { kind: "v86", memoryMb: 32, vgaMemoryMb: 2, drive: "hda", acpi: false },
    distribution: "bring-your-own",
    notes: "Program Manager and TrueType: the version that took Windows mainstream.",
    weight: "light",
    byoHint: "A hard-disk image (.img) with MS-DOS and Windows 3.1 installed.",
  },
  {
    id: "windows-95",
    name: "Windows 95",
    year: 1995,
    family: "windows",
    engine: { kind: "v86", memoryMb: 64, vgaMemoryMb: 8, drive: "hda", acpi: false },
    distribution: "bring-your-own",
    notes: "The Start button and the taskbar arrive.",
    weight: "medium",
    byoHint: "A hard-disk image (.img) with Windows 95 installed, made from your own install disc.",
  },
  {
    id: "windows-98",
    name: "Windows 98",
    year: 1998,
    family: "windows",
    engine: { kind: "v86", memoryMb: 128, vgaMemoryMb: 8, drive: "hda", acpi: false },
    distribution: "bring-your-own",
    notes: "The peak of the 95 era, with the web built into the desktop.",
    weight: "medium",
    byoHint: "A hard-disk image (.img) with Windows 98 installed, made from your own install disc.",
  },
  {
    id: "kolibrios",
    name: "KolibriOS",
    year: 2004,
    family: "pc",
    engine: {
      kind: "v86",
      memoryMb: 128,
      vgaMemoryMb: 8,
      drive: "fda",
      image: { url: "/free-images/kolibri.img", size: 1474560 },
      acpi: false,
    },
    distribution: "hosted-free",
    notes: "A whole graphical OS written in assembly that fits on one floppy disk.",
    weight: "light",
  },
  {
    id: "windows-xp",
    name: "Windows XP",
    year: 2001,
    family: "windows",
    engine: { kind: "v86", memoryMb: 512, vgaMemoryMb: 16, drive: "hda", acpi: false },
    distribution: "bring-your-own",
    notes: "The most iconic Windows, with the green hill.",
    weight: "heavy",
    caveat: "Experimental: v86 boots XP only with tweaks, and it takes minutes.",
    byoHint: "A hard-disk image with Windows XP installed and the PC type set to Standard PC.",
  },
];

export const SYSTEMS_BY_ID: ReadonlyMap<string, SystemSpec> = new Map(SYSTEMS.map((s) => [s.id, s]));

/** Systems in timeline order (by year, then name). */
export function chronological(systems: readonly SystemSpec[] = SYSTEMS): SystemSpec[] {
  return [...systems].sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));
}

/** Mac and NeXT share the top rail; Windows and other PCs share the bottom one (HANDBOOK 7.1). */
export function rail(spec: SystemSpec): "apple" | "pc" {
  return spec.family === "mac" || spec.family === "next" ? "apple" : "pc";
}
