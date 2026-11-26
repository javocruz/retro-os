import { describe, expect, it } from "vitest";
import { armWatchdog, sampleWatchdog } from "./watchdog";

const STALL = 10_000;

describe("watchdog", () => {
  it("stays quiet while the counter moves", () => {
    let s = armWatchdog(0);
    for (let t = 0; t <= 60_000; t += 2000) s = sampleWatchdog(s, t * 1000, t, STALL);
    expect(s.frozen).toBe(false);
  });

  it("reports frozen once the counter has stood still for the stall window", () => {
    let s = armWatchdog(0);
    s = sampleWatchdog(s, 500, 0, STALL);
    s = sampleWatchdog(s, 500, 9000, STALL);
    expect(s.frozen).toBe(false);
    s = sampleWatchdog(s, 500, 10_000, STALL);
    expect(s.frozen).toBe(true);
  });

  it("restarts the stall clock whenever the counter moves", () => {
    let s = armWatchdog(0);
    s = sampleWatchdog(s, 1, 0, STALL);
    s = sampleWatchdog(s, 1, 8000, STALL);
    s = sampleWatchdog(s, 2, 9000, STALL);
    s = sampleWatchdog(s, 2, 18_000, STALL);
    expect(s.frozen).toBe(false);
    s = sampleWatchdog(s, 2, 19_000, STALL);
    expect(s.frozen).toBe(true);
  });

  it("measures from the first sample, not from when it was armed", () => {
    // Armed long before the first sample (e.g. a slow first tick) must not trip immediately.
    const s = sampleWatchdog(armWatchdog(0), 7, 30_000, STALL);
    expect(s.frozen).toBe(false);
  });

  it("stays frozen until re-armed", () => {
    let s = sampleWatchdog(armWatchdog(0), 1, 0, STALL);
    s = sampleWatchdog(s, 1, STALL, STALL);
    expect(sampleWatchdog(s, 99, STALL + 1, STALL).frozen).toBe(true);
    expect(armWatchdog(STALL + 2).frozen).toBe(false);
  });
});
