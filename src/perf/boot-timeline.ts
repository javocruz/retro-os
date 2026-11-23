/**
 * Boot timeline (roadmap 8.2): when each phase of a machine's boot happened, as standard User Timing marks
 * (`performance.mark`), so DevTools' Performance panel, the `?debug=perf` overlay and the CI budget tests all
 * read the same numbers.
 */

/** Phases in the order they normally happen. Adapters report the ones they can observe. */
export const BOOT_PHASES = ["power-on", "code-loaded", "assets-loaded", "running", "first-frame"] as const;
export type BootPhase = (typeof BOOT_PHASES)[number];

export type BootEntry = { phase: BootPhase; at: number };

/** Mark names look like `retroos:boot:freedos:running`, so they are easy to find and filter. */
export function markName(systemId: string, phase: BootPhase): string {
  return `retroos:boot:${systemId}:${phase}`;
}

type Clock = { now(): number; mark(name: string): void };

const browserClock: Clock = {
  now: () => performance.now(),
  mark: (name) => {
    try {
      performance.mark(name);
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

  constructor(systemId: string, clock: Clock = browserClock) {
    this.systemId = systemId;
    this.#clock = clock;
    this.#start = clock.now();
    this.mark("power-on");
  }

  /** Record a phase the first time it happens; later repeats (e.g. every screen update) are ignored. */
  mark(phase: BootPhase): void {
    if (this.#entries.some((e) => e.phase === phase)) return;
    this.#entries.push({ phase, at: this.#clock.now() - this.#start });
    this.#clock.mark(markName(this.systemId, phase));
  }

  /** Milliseconds since power-on, in the order phases happened. */
  get entries(): readonly BootEntry[] {
    return this.#entries;
  }

  /** e.g. "freedos: code-loaded 120 ms · running 398 ms · first-frame 410 ms" */
  summary(): string {
    const parts = this.#entries
      .filter((e) => e.phase !== "power-on")
      .map((e) => `${e.phase} ${Math.round(e.at)} ms`);
    return `${this.systemId}: ${parts.join(" · ") || "starting"}`;
  }
}
