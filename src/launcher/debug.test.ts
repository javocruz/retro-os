import { describe, expect, it } from "vitest";
import { debugFlags } from "./debug";

describe("debugFlags", () => {
  it("reads known flags and ignores the rest", () => {
    expect(debugFlags("?debug=perf,evil", false)).toEqual(new Set(["perf"]));
    expect(debugFlags("", false)).toEqual(new Set());
    expect(debugFlags("?debug=", true)).toEqual(new Set());
  });

  it("only honours short-timeouts in test builds", () => {
    expect(debugFlags("?debug=short-timeouts", false)).toEqual(new Set());
    expect(debugFlags("?debug=short-timeouts", true)).toEqual(new Set(["short-timeouts"]));
  });

  it("only honours the crash switches in test builds", () => {
    expect(debugFlags("?debug=crash-stage,crash-panel", false)).toEqual(new Set());
    expect(debugFlags("?debug=crash-stage,crash-panel", true)).toEqual(
      new Set(["crash-stage", "crash-panel"]),
    );
  });
});
