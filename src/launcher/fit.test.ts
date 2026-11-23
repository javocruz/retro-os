import { describe, expect, it } from "vitest";
import { fitScale } from "./fit";

describe("fitScale", () => {
  it("enlarges by whole numbers only", () => {
    expect(fitScale({ width: 512, height: 342 }, { width: 1200, height: 800 })).toBe(2);
    expect(fitScale({ width: 640, height: 480 }, { width: 1300, height: 1000 })).toBe(2);
  });

  it("keeps 1 when it fits but cannot double", () => {
    expect(fitScale({ width: 800, height: 600 }, { width: 1200, height: 900 })).toBe(1);
  });

  it("shrinks fractionally when the guest screen is bigger than the box", () => {
    expect(fitScale({ width: 1120, height: 832 }, { width: 560, height: 800 })).toBeCloseTo(0.5);
  });

  it("is 1 for anything not laid out yet", () => {
    expect(fitScale({ width: 0, height: 0 }, { width: 800, height: 600 })).toBe(1);
    expect(fitScale({ width: 640, height: 480 }, { width: 0, height: 600 })).toBe(1);
  });
});
