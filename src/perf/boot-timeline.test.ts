import { describe, expect, it } from "vitest";
import { BootTimeline, TextScreenWatcher, markName } from "./boot-timeline";

function fakeClock(start = 1000) {
  let t = start;
  const marks: { name: string; at: number }[] = [];
  return {
    clock: { now: () => t, mark: (name: string, at: number) => void marks.push({ name, at }) },
    advance: (ms: number) => void (t += ms),
    marks,
  };
}

describe("BootTimeline", () => {
  it("counts from the click, not from when the machine mounted", () => {
    const { clock, advance, marks } = fakeClock(1000);
    advance(450); // CRT animation and state loading happened before the timeline was created
    const tl = new BootTimeline("freedos", 1000, clock);
    tl.mark("running");
    expect(tl.entries).toEqual([
      { phase: "power-on", at: 0 },
      { phase: "running", at: 450 },
    ]);
    expect(marks[0]).toEqual({ name: markName("freedos", "power-on"), at: 1000 });
  });

  it("records phases in order, each once", () => {
    const { clock, advance } = fakeClock();
    const tl = new BootTimeline("freedos", undefined, clock);
    advance(100);
    tl.mark("code-loaded");
    tl.mark("code-loaded");
    advance(300);
    tl.mark("running");
    expect(tl.entries.map((e) => e.phase)).toEqual(["power-on", "code-loaded", "running"]);
  });

  it("ignores a phase reported after a later one", () => {
    const { clock, advance } = fakeClock();
    const tl = new BootTimeline("kolibrios", undefined, clock);
    advance(10);
    tl.mark("running");
    advance(10);
    tl.mark("assets-loaded"); // v86 fires its 'loaded' event after 'started'
    tl.mark("desktop");
    expect(tl.entries.map((e) => e.phase)).toEqual(["power-on", "running", "desktop"]);
  });

  it("summarises for the debug overlay", () => {
    const { clock, advance } = fakeClock();
    const tl = new BootTimeline("freedos", undefined, clock);
    expect(tl.summary()).toBe("freedos: starting");
    advance(398.4);
    tl.mark("running");
    expect(tl.summary()).toBe("freedos: running 398 ms");
  });
});

describe("TextScreenWatcher", () => {
  const typeAt = (w: TextScreenWatcher, row: number, col: number, text: string) =>
    [...text].map((c, i) => w.put(row, col + i, c.charCodeAt(0))).at(-1);

  it("spots the target once it is drawn on one row", () => {
    const w = new TextScreenWatcher("A:\\>");
    expect(typeAt(w, 3, 0, "Welcome to FreeDOS")).toBe(false);
    expect(typeAt(w, 24, 0, "A:\\")).toBe(false);
    expect(w.put(24, 3, ">".charCodeAt(0))).toBe(true);
  });

  it("doesn't match text split across rows", () => {
    const w = new TextScreenWatcher("A:\\>");
    typeAt(w, 1, 78, "A:");
    expect(typeAt(w, 2, 0, "\\>")).toBe(false);
  });

  it("sees overwritten characters", () => {
    const w = new TextScreenWatcher("OK");
    typeAt(w, 0, 0, "NO");
    expect(typeAt(w, 0, 0, "OK")).toBe(true);
  });
});
