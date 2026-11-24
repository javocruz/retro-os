/**
 * Boot timeline (roadmap 8.2): when each phase of a machine's boot happened, as standard User Timing marks
 * (`performance.mark`), so DevTools' Performance panel, the `?debug=perf` overlay and the CI budget tests all
 * read the same numbers.
 *
 * Phases, in order. Adapters report the ones they can observe, so some may be missing:
 * - power-on: the visitor's click (passed in, so waits before the machine mounts are counted).
 * - code-loaded: the emulator's code is ready (v86 module imported; Infinite Mac's page loaded).
 * - assets-loaded: BIOS and disk downloads finished (v86 only; nothing to download for a visitor's own file).
 * - running: the emulated CPU is running.
 * - desktop: the guest is usable, by a per-system signal (e.g. FreeDOS's `A:\>` prompt). Not available for
 *   Infinite Mac, whose embed doesn't report it without streaming every frame to us.
 */
export const BOOT_PHASES = ["power-on", "code-loaded", "assets-loaded", "running", "desktop"] as const;
export type BootPhase = (typeof BOOT_PHASES)[number];

export type BootEntry = { phase: BootPhase; at: number };

/** Mark names look like `retroos:boot:freedos:running`, so they are easy to find and filter. */
export function markName(systemId: string, phase: BootPhase): string {
  return `retroos:boot:${systemId}:${phase}`;
}

type Clock = { now(): number; mark(name: string, startTime: number): void };

const browserClock: Clock = {
  now: () => performance.now(),
  mark: (name, startTime) => {
    try {
      performance.mark(name, { startTime });
    } catch {
      // Marks are diagnostics; never let them break a boot.
    }
  },
};

export class BootTimeline {
  readonly systemId: string;
  #clock: Clock;
  #start: number;
  #entries: BootEntry[] = [];

  /** `startedAt`: when the visitor clicked (performance.now() time); defaults to now. */
  constructor(systemId: string, startedAt?: number, clock: Clock = browserClock) {
    this.systemId = systemId;
    this.#clock = clock;
    this.#start = startedAt ?? clock.now();
    this.#record("power-on", this.#start);
  }

  /**
   * Record a phase the first time it happens. Phases only move forward: a phase reported after a later one
   * (e.g. a resumed screen drawing before the CPU runs) is ignored rather than recorded out of order.
   */
  mark(phase: BootPhase): void {
    if (this.#entries.some((e) => e.phase === phase)) return;
    const last = this.#entries.at(-1);
    if (last && BOOT_PHASES.indexOf(phase) < BOOT_PHASES.indexOf(last.phase)) return;
    this.#record(phase, this.#clock.now());
  }

  /** Milliseconds since power-on, in phase order. */
  get entries(): readonly BootEntry[] {
    return this.#entries;
  }

  /** e.g. "freedos: code-loaded 120 ms · running 398 ms · desktop 779 ms" */
  summary(): string {
    const parts = this.#entries
      .filter((e) => e.phase !== "power-on")
      .map((e) => `${e.phase} ${Math.round(e.at)} ms`);
    return `${this.systemId}: ${parts.join(" · ") || "starting"}`;
  }

  #record(phase: BootPhase, time: number) {
    this.#entries.push({ phase, at: time - this.#start });
    this.#clock.mark(markName(this.systemId, phase), time);
  }
}

/**
 * Watches a text-mode screen as v86 draws it, character by character, and reports when `target` appears on
 * one row. Cheaper and leak-free compared with polling the screen on a timer.
 */
export class TextScreenWatcher {
  #rows = new Map<number, string[]>();
  #target: string;

  constructor(target: string) {
    this.#target = target;
  }

  /** Feed one `screen-put-char` event; returns true once the target text is on screen. */
  put(row: number, col: number, chr: number): boolean {
    let line = this.#rows.get(row);
    if (!line) this.#rows.set(row, (line = []));
    line[col] = String.fromCharCode(chr);
    return Array.from(line, (c) => c ?? " ")
      .join("")
      .includes(this.#target);
  }
}
