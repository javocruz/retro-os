import { describe, expect, it } from "vitest";
import { BootTimeline, markName } from "./boot-timeline";

function fakeClock() {
  let t = 1000;
  const marks: string[] = [];
  return {
    clock: { now: () => t, mark: (n: string) => void marks.push(n) },
    advance: (ms: number) => void (t += ms),
    marks,
  };
}

describe("BootTimeline", () => {
  it("records phases relative to power-on, as named marks", () => {
    const { clock, advance, marks } = fakeClock();
    const tl = new BootTimeline("freedos", clock);
    advance(120);
    tl.mark("code-loaded");
    advance(280);
    tl.mark("running");
    expect(tl.entries).toEqual([
      { phase: "power-on", at: 0 },
      { phase: "code-loaded", at: 120 },
      { phase: "running", at: 400 },
    ]);
    expect(marks).toEqual([
      markName("freedos", "power-on"),
      markName("freedos", "code-loaded"),
      markName("freedos", "running"),
    ]);
  });

  it("keeps only the first occurrence of a phase", () => {
    const { clock, advance } = fakeClock();
    const tl = new BootTimeline("kolibrios", clock);
    advance(10);
    tl.mark("first-frame");
    advance(10);
    tl.mark("first-frame");
    expect(tl.entries.filter((e) => e.phase === "first-frame")).toEqual([{ phase: "first-frame", at: 10 }]);
  });

  it("summarises for the debug overlay", () => {
    const { clock, advance } = fakeClock();
    const tl = new BootTimeline("freedos", clock);
    expect(tl.summary()).toBe("freedos: starting");
    advance(398.4);
    tl.mark("running");
    expect(tl.summary()).toBe("freedos: running 398 ms");
  });

  it("names marks so they can be filtered", () => {
    expect(markName("macos-8.1", "running")).toBe("retroos:boot:macos-8.1:running");
  });
});
