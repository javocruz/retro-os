import type { SystemSpec } from "./machines/types";

/**
 * The full roster (HANDBOOK 4). Macs and NeXT run through Infinite Mac's embed, so we host no Apple code;
 * Windows is bring-your-own-image on v86; FreeDOS and KolibriOS are freely licensed and hosted by us. The
 * public site shows only the Mac and NeXT part (see `PCS_ENABLED`).
 */
export const ROSTER: readonly SystemSpec[] = [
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
    tryThis: [
      "Open the Apple menu for the desk accessories: Calculator, Note Pad, Puzzle, Alarm Clock.",
      "Drag something to the Trash and watch it bulge.",
      "Open Control Panel to change the desktop pattern.",
    ],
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
    tryThis: [
      "Double-click a window's title bar to roll it up (WindowShade).",
      "Open Stickies from the Apple menu.",
      "Use Find File from the Apple menu to search the disk.",
    ],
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
    tryThis: [
      "Control-click the desktop for a contextual menu.",
      "Hold a dragged file over a folder: it springs open.",
      "Drag a window to the bottom edge to turn it into a pop-up tab.",
    ],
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
    tryThis: [
      "Open Sherlock from the Apple menu and search for a file.",
      "Look at Control Panels → Multiple Users.",
      "Choose About This Computer from the Apple menu.",
    ],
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
    tryThis: [
      "Double-click an app in the Dock on the right edge.",
      "Use the vertical menu at the top left; submenus can be torn off.",
      "Browse files in the Workspace Manager's column view.",
    ],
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
    tryThis: [
      "Click the Spotlight magnifier at the top right.",
      "Open Dashboard from the Dock.",
      "Watch the Dock magnify as the pointer moves along it.",
    ],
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
      desktopWhen: { text: "A:\\>" },
    },
    distribution: "hosted-free",
    tryThis: [
      "Type dir and press Enter.",
      "Type tetris (or snake, or invaders) for a game.",
      "Type ver to see the version.",
    ],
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
    tryThis: [
      "Open the Games group in Program Manager: Solitaire and Minesweeper.",
      "Paint something in Paintbrush (Accessories).",
      "Browse your disk in File Manager.",
    ],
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
    tryThis: [
      "Click Start.",
      "Right-click the desktop and choose Properties.",
      "Find Minesweeper under Programs → Accessories → Games.",
    ],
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
    tryThis: [
      "Use the Quick Launch icons next to Start.",
      "Open My Computer and switch to Web-style folders.",
      "Play FreeCell from Accessories → Games.",
    ],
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
      desktopWhen: { graphics: true },
    },
    distribution: "hosted-free",
    tryThis: [
      "Double-click any desktop icon: every program fits on this floppy.",
      "Open the menu at the bottom left.",
      "Run several programs at once: it multitasks.",
    ],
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
    tryThis: [
      "Click the green Start button.",
      "Open Display Properties to see the hill wallpaper.",
      "Play Pinball from All Programs → Games.",
    ],
    notes: "The most iconic Windows, with the green hill.",
    weight: "heavy",
    caveat: "Experimental: v86 boots XP only with tweaks, and it takes minutes.",
    byoHint: "A hard-disk image with Windows XP installed and the PC type set to Standard PC.",
  },
];

export type RosterFlags = { pcs: boolean };

/** Mac and NeXT share the top rail; Windows and other PCs share the bottom one (HANDBOOK 7.1). */
export function rail(spec: SystemSpec): "apple" | "pc" {
  return spec.family === "mac" || spec.family === "next" ? "apple" : "pc";
}

/** The systems a build shows: with `pcs` off, every system on the PC rail is dropped. */
export function publicRoster(roster: readonly SystemSpec[], flags: RosterFlags): SystemSpec[] {
  return roster.filter((s) => flags.pcs || rail(s) !== "pc");
}

/**
 * The public site shows Mac and NeXT only. PCs (FreeDOS, KolibriOS and the held-back Windows) stay in the
 * roster for contributors: test builds keep them so the v86 flows stay covered, and `VITE_PCS=1` turns them
 * on in any build.
 */
export const PCS_ENABLED =
  import.meta.env.VITE_PCS === "1" ||
  import.meta.env.VITE_TEST_HOOKS === "1" ||
  import.meta.env.MODE === "test";

export const SYSTEMS: readonly SystemSpec[] = publicRoster(ROSTER, { pcs: PCS_ENABLED });

export const SYSTEMS_BY_ID: ReadonlyMap<string, SystemSpec> = new Map(SYSTEMS.map((s) => [s.id, s]));

/** Systems in timeline order (by year, then name). */
export function chronological(systems: readonly SystemSpec[] = SYSTEMS): SystemSpec[] {
  return [...systems].sort((a, b) => a.year - b.year || a.name.localeCompare(b.name));
}
