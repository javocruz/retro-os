import { describe, expect, it } from "vitest";
import { debugFlags } from "./debug";

describe("debugFlags", () => {
  it("reads known flags and ignores the rest", () => {
    expect(debugFlags("?debug=perf,crash-stage,evil")).toEqual(new Set(["perf", "crash-stage"]));
    expect(debugFlags("")).toEqual(new Set());
    expect(debugFlags("?debug=")).toEqual(new Set());
  });
});
