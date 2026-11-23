import { describe, expect, it } from "vitest";
import type { BootPhase } from "../perf/boot-timeline";
import type { V86Engine } from "./types";
import { attachBootPhases, type V86Events } from "./v86";

/** A stand-in for v86's event bus: records listeners so tests can fire events and count leftovers. */
function fakeEmulator() {
  const listeners = new Map<string, Set<(arg: unknown) => void>>();
  const emulator = {
    add_listener: (event: string, fn: (arg: unknown) => void) => {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(fn);
    },
    remove_listener: (event: string, fn: (arg: unknown) => void) => {
      listeners.get(event)?.delete(fn);
    },
  };
  const fire = (event: string, arg?: unknown) => [...(listeners.get(event) ?? [])].forEach((fn) => fn(arg));
  const count = () => [...listeners.values()].reduce((n, s) => n + s.size, 0);
  return { emulator: emulator as unknown as V86Events, fire, count };
}

const engine: V86Engine = {
  kind: "v86",
  memoryMb: 32,
  vgaMemoryMb: 2,
  drive: "fda",
  acpi: false,
  desktopWhen: { text: "A:\\>" },
};
const progress = (
  file_index: number,
  file_count: number,
  loaded: number,
  total = 100,
  file_name = "x.bin",
) => ({
  file_index,
  file_count,
  loaded,
  total,
  lengthComputable: true,
  file_name,
});
const type = (fire: (e: string, a?: unknown) => void, row: number, text: string) =>
  [...text].forEach((c, col) => fire("screen-put-char", [row, col, c.charCodeAt(0)]));

describe("attachBootPhases", () => {
  it("reports a cold boot's phases once each, in order, and removes its own listeners", () => {
    const { emulator, fire, count } = fakeEmulator();
    const phases: BootPhase[] = [];
    attachBootPhases(emulator, engine, (p) => phases.push(p));

    fire("download-progress", progress(0, 1, 100, 100, "/assets/v86-abc.wasm")); // the emulator itself: not yet
    fire("download-progress", progress(0, 3, 100)); // first file done: not yet
    fire("download-progress", progress(2, 3, 50));
    fire("download-progress", progress(2, 3, 100)); // last file done
    fire("emulator-started");
    type(fire, 0, "SeaBIOS (version x)");
    type(fire, 24, "A:\\>");
    type(fire, 24, "A:\\>"); // drawn again: no second report

    expect(phases).toEqual(["assets-loaded", "running", "desktop"]);
    expect(count()).toBe(0);
  });

  it("on resume, reports desktop after running even though the screen is drawn first", () => {
    const { emulator, fire } = fakeEmulator();
    const phases: BootPhase[] = [];
    attachBootPhases(emulator, engine, (p) => phases.push(p));
    type(fire, 24, "A:\\>"); // restore_state redraws the screen before run()
    fire("emulator-started");
    expect(phases).toEqual(["running", "desktop"]);
  });

  it("uses the graphics-mode signal when asked", () => {
    const { emulator, fire } = fakeEmulator();
    const phases: BootPhase[] = [];
    attachBootPhases(emulator, { ...engine, desktopWhen: { graphics: true } }, (p) => phases.push(p));
    fire("emulator-started");
    fire("screen-set-size", [720, 400, 0]); // text mode
    fire("screen-set-size", [1024, 768, 32]); // graphics
    expect(phases).toEqual(["running", "desktop"]);
  });

  it("the returned function removes everything left when the machine is destroyed early", () => {
    const { emulator, count } = fakeEmulator();
    const detach = attachBootPhases(emulator, engine, () => undefined);
    expect(count()).toBe(3);
    detach();
    expect(count()).toBe(0);
  });
});
