/**
 * Frozen-guest detection (roadmap 10.4). Pure: the caller samples a machine's progress counter on a timer and
 * passes the time in, so the logic is testable with fake timestamps.
 */
export type WatchdogTiming = {
  /** How often the launcher samples the counter. */
  sampleMs: number;
  /** How long the counter may stand still before the machine counts as frozen. */
  stallMs: number;
};

export const WATCHDOG_TIMING: WatchdogTiming = { sampleMs: 2000, stallMs: 10_000 };
/** Test builds with `?debug=freeze` use this, so the end-to-end test doesn't wait 10 s. */
export const WATCHDOG_TIMING_FAST: WatchdogTiming = { sampleMs: 250, stallMs: 1500 };

export type WatchdogState = {
  /** Last counter value seen, and when it last changed (or when watching started). */
  last: number | undefined;
  changedAt: number;
  frozen: boolean;
};

/** Start (or re-arm) watching at time `now`: the stall clock starts from here, not from an earlier sample. */
export function armWatchdog(now: number): WatchdogState {
  return { last: undefined, changedAt: now, frozen: false };
}

/** Feed one sample. Once frozen stays true until the watchdog is re-armed. */
export function sampleWatchdog(
  state: WatchdogState,
  counter: number,
  now: number,
  stallMs: number,
): WatchdogState {
  if (state.frozen) return state;
  if (state.last === undefined || counter !== state.last) {
    return { last: counter, changedAt: now, frozen: false };
  }
  return now - state.changedAt >= stallMs ? { ...state, frozen: true } : state;
}
