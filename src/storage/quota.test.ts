import { describe, expect, it } from "vitest";
import {
  chooseEvictions,
  fitsInQuota,
  formatBytes,
  freeBytes,
  netBytes,
  safetyMargin,
  shortfall,
} from "./quota";

const MB = 1024 * 1024;
const GB = 1024 * MB;

describe("safetyMargin", () => {
  it("is 50 MB on small quotas, 10% on mid ones, capped at 1 GB", () => {
    expect(safetyMargin(100 * MB)).toBe(50 * MB);
    expect(safetyMargin(2 * GB)).toBeCloseTo(0.2 * GB);
    expect(safetyMargin(100 * GB)).toBe(GB);
  });
});

describe("fitsInQuota", () => {
  const estimate = { usage: 100 * MB, quota: 1000 * MB }; // 900 MB free, margin 100 MB

  it("fits when the bytes plus the margin are free", () => {
    expect(fitsInQuota(estimate, 800 * MB)).toBe(true);
  });

  it("does not fit when it would eat into the margin", () => {
    expect(fitsInQuota(estimate, 801 * MB)).toBe(false);
    expect(shortfall(estimate, 850 * MB)).toBe(50 * MB);
  });

  it("assumes it fits when the browser gives no estimate", () => {
    expect(fitsInQuota(undefined, 10 * GB)).toBe(true);
    expect(fitsInQuota({}, 10 * GB)).toBe(true);
    expect(fitsInQuota({ usage: 5 }, 10 * GB)).toBe(true);
    expect(freeBytes({ quota: 5 })).toBeUndefined();
  });

  it("never reports negative free space", () => {
    expect(freeBytes({ usage: 10, quota: 5 })).toBe(0);
  });
});

describe("chooseEvictions", () => {
  const c = (systemId: string, size: number, lastUsedAt: string) => ({ systemId, size, lastUsedAt });
  const states = [
    c("kolibrios", 10, "2026-11-03T00:00:00Z"),
    c("windows-98", 30, "2026-11-01T00:00:00Z"),
    c("freedos", 5, "2026-11-02T00:00:00Z"),
  ];

  it("takes the least recently used first, until enough is freed", () => {
    expect(chooseEvictions(states, "windows-95", 35)).toEqual({
      evict: ["windows-98", "freedos"],
      enough: true,
    });
    expect(chooseEvictions(states, "windows-95", 1)).toEqual({ evict: ["windows-98"], enough: true });
  });

  it("never evicts the system being saved", () => {
    expect(chooseEvictions(states, "windows-98", 10)).toEqual({
      evict: ["freedos", "kolibrios"],
      enough: true,
    });
  });

  it("evicts nothing when nothing is needed", () => {
    expect(chooseEvictions(states, "windows-95", 0)).toEqual({ evict: [], enough: true });
  });

  it("says so when everything together is not enough", () => {
    expect(chooseEvictions(states, "windows-95", 1000).enough).toBe(false);
  });

  it("treats an unreadable date as the oldest", () => {
    const withJunk = [...states, c("windows-3.1", 1, "")];
    expect(chooseEvictions(withJunk, "x", 1).evict).toEqual(["windows-3.1"]);
  });
});

describe("formatBytes", () => {
  it("picks a readable unit", () => {
    expect(formatBytes(500)).toBe("1 KB");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(12 * MB)).toBe("12 MB");
    expect(formatBytes(1.5 * GB)).toBe("1.5 GB");
  });
});

describe("netBytes", () => {
  it("counts only what a replacement adds on top of the copy it replaces", () => {
    const estimate = { usage: 900 * MB, quota: 1000 * MB }; // 100 MB free, margin 100 MB
    // A 300 MB image does not fit alone, but over an existing 300 MB copy it adds nothing.
    expect(shortfall(estimate, 300 * MB)).toBeGreaterThan(0);
    expect(shortfall(estimate, netBytes(300 * MB, 300 * MB))).toBe(0);
    expect(netBytes(300 * MB, 400 * MB)).toBe(0);
    expect(netBytes(300 * MB)).toBe(300 * MB);
  });
});
