import { describe, expect, it } from "vitest";
import { shouldPrefetch } from "./prefetch";

describe("shouldPrefetch", () => {
  it("prefetches on fast or unknown connections", () => {
    expect(shouldPrefetch(undefined)).toBe(true);
    expect(shouldPrefetch({ effectiveType: "4g" })).toBe(true);
    expect(shouldPrefetch({})).toBe(true);
  });

  it("respects Save-Data and slow connections", () => {
    expect(shouldPrefetch({ saveData: true, effectiveType: "4g" })).toBe(false);
    expect(shouldPrefetch({ effectiveType: "3g" })).toBe(false);
    expect(shouldPrefetch({ effectiveType: "2g" })).toBe(false);
  });
});
