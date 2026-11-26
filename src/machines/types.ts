import type { BootPhase } from "../perf/boot-timeline";

/**
 * The one interface every emulator is wrapped in (HANDBOOK 6.2), so the launcher never cares which
 * emulator is running. Adapters live next to this file, one per emulator family.
 */
export interface Machine {
  /**
   * Load the emulator and disks into `container`, then start booting. Resolves once the guest is
   * running (not when the desktop appears: that depends on the guest). Reports progress for the
   * launcher's boot screen.
   */
  boot(opts: BootOptions): Promise<void>;
  pause(): void;
  resume(): void;
  /**
   * A number that keeps growing while the guest runs (v86: instructions executed), so the launcher can tell a
   * frozen machine from an idle one. Absent when the emulator runs elsewhere (the Infinite Mac frame).
   */
  progressCounter?(): number;
  /** Snapshot of the whole machine, when the emulator supports it (v86 does; the embed does not). */
  saveState?(): Promise<ArrayBuffer>;
  /** Keyboard and mouse: capture while focused, release on request. */
  setInputCaptured(on: boolean): void;
  /** 0..1. Some adapters cannot control volume; they ignore it and say so in `capabilities`. */
  setVolume(v: number): void;
  /** Tear everything down and free memory before the next machine boots. Safe to call twice. */
  destroy(): Promise<void>;
  readonly capabilities: MachineCapabilities;
}

export type BootOptions = {
  container: HTMLElement;
  /** Space available for the guest screen, so adapters can pick a crisp integer scale. */
  viewport?: { width: number; height: number };
  onProgress(p: number, label: string): void;
  /** A boot phase was reached (roadmap 8.2); adapters report the ones they can observe. */
  onPhase?(phase: BootPhase): void;
  /** The guest stopped after booting: it shut itself down, or the emulator hit an error. */
  onStop?(info: StopInfo): void;
  /** A state from `saveState()` to resume instead of cold-booting. */
  state?: ArrayBuffer;
  /** Disk image the visitor chose from their own computer (bring-your-own systems). */
  userImage?: File;
  /** Which drive `userImage` goes in; an ISO is a CD-ROM. Defaults to the system's own drive. */
  userImageMedia?: "hdd" | "cdrom";
  signal?: AbortSignal;
};

export type StopInfo = { kind: "exited" } | { kind: "error"; message: string };

export type MachineCapabilities = {
  saveState: boolean;
  volume: boolean;
  /** True when the guest sees absolute mouse coordinates (no pointer lock needed). */
  absoluteMouse: boolean;
};

export type MachineFactory = (spec: SystemSpec) => Machine;

/** Where the disk images come from (HANDBOOK 5, "Safer ways to run it"). */
export type Distribution =
  /** Run through Infinite Mac's public embed: they host the disks and ROMs, we host nothing. */
  | "infinite-mac-embed"
  /** Freely licensed system we may host ourselves (FreeDOS, KolibriOS). */
  | "hosted-free"
  /** The visitor supplies their own disk image; it never leaves their browser. */
  | "bring-your-own";

export type Family = "mac" | "next" | "windows" | "pc";

export type InfiniteMacEngine = {
  kind: "infinite-mac";
  /** Infinite Mac's system disk name, as its `disk` URL parameter expects. */
  disk: string;
  /** Guest screen in CSS pixels before scaling. */
  screen: { width: number; height: number };
  /** Attach Infinite Mac's library disk of period software. */
  infiniteHd: boolean;
  /** Infinite Mac machine name, when the disk's default machine is not wanted. */
  machine?: string;
};

export type V86Engine = {
  kind: "v86";
  memoryMb: number;
  vgaMemoryMb: number;
  /** Which drive the boot image goes into. */
  drive: "fda" | "hda" | "cdrom";
  /** Hosted image (only for hosted-free systems). */
  image?: { url: string; size: number };
  acpi: boolean;
  /**
   * How to tell the guest is usable, for the boot timeline's "desktop" phase: text on screen (e.g. a DOS
   * prompt) or the switch to a graphics mode. Omitted where no signal is reliable (e.g. Windows).
   */
  desktopWhen?: { text: string } | { graphics: true };
};

export type Engine = InfiniteMacEngine | V86Engine;

export type SystemSpec = {
  /** Stable id, used in URLs and storage keys: 'macos-8.1'. */
  id: string;
  /** Descriptive name shown in the launcher. */
  name: string;
  year: number;
  family: Family;
  engine: Engine;
  distribution: Distribution;
  /** One line for the timeline card, written by us. */
  notes: string;
  /** Three things to try once it's running (HANDBOOK 7.3). */
  tryThis: readonly [string, string, string];
  /** Rough weight, so the launcher can warn before a heavy boot. */
  weight: "light" | "medium" | "heavy";
  /** Shown as a caveat on the card (e.g. "experimental: slow to boot"). */
  caveat?: string;
  /** For bring-your-own systems: what file the visitor should pick. */
  byoHint?: string;
};
