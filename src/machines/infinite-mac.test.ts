import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  InfiniteMacMachine,
  OFFLINE_MESSAGE,
  SLOW_LABEL,
  UNREACHABLE_MESSAGE,
  type InfiniteMacOptions,
} from "./infinite-mac";
import type { BootOptions, SystemSpec } from "./types";

const spec: SystemSpec = {
  id: "macos-8.1",
  name: "Mac OS 8.1",
  year: 1997,
  family: "mac",
  engine: {
    kind: "infinite-mac",
    disk: "Mac OS 8.1",
    screen: { width: 640, height: 480 },
    infiniteHd: false,
  },
  distribution: "infinite-mac-embed",
  notes: "",
  tryThis: ["", "", ""],
  weight: "light",
};

/** The node test environment has no DOM; this is just enough of one for the adapter's boot path. */
function fakeDom() {
  const win = new EventTarget() as EventTarget & {
    setTimeout: typeof setTimeout;
    clearTimeout: typeof clearTimeout;
  };
  // Look the timers up late so vi.useFakeTimers() (which replaces the globals) is honoured.
  win.setTimeout = ((...a: Parameters<typeof setTimeout>) =>
    globalThis.setTimeout(...a)) as typeof setTimeout;
  win.clearTimeout = ((id: Parameters<typeof clearTimeout>[0]) =>
    globalThis.clearTimeout(id)) as typeof clearTimeout;
  const frameWindow = {};
  const iframe = Object.assign(new EventTarget(), {
    sandbox: { add() {} },
    contentWindow: frameWindow,
    remove() {},
    focus() {},
    blur() {},
  });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { createElement: () => iframe });
  return { win, frameWindow, iframe };
}

function boot(options: InfiniteMacOptions) {
  const labels: string[] = [];
  const container = { replaceChildren() {} } as unknown as HTMLElement;
  const machine = new InfiniteMacMachine(spec, options);
  const opts: BootOptions = { container, onProgress: (_p, l) => labels.push(l) };
  const result = machine.boot(opts);
  // Settled promises that nobody awaits yet must not count as unhandled.
  result.catch(() => {});
  return { result, labels, machine };
}

const reachable = () => Promise.resolve({});

describe("Infinite Mac boot health", () => {
  let dom: ReturnType<typeof fakeDom>;
  beforeEach(() => {
    vi.useFakeTimers();
    dom = fakeDom();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const loaded = () => {
    const event = new Event("message") as Event & { origin: string; source: unknown; data: unknown };
    Object.assign(event, {
      origin: "https://infinitemac.org",
      source: dom.frameWindow,
      data: { type: "emulator_loaded" },
    });
    dom.win.dispatchEvent(event);
  };

  it("fails at once when offline, without probing", async () => {
    const probe = vi.fn(reachable);
    const { result } = boot({ isOnline: () => false, probe });
    await expect(result).rejects.toThrow(OFFLINE_MESSAGE);
    expect(probe).not.toHaveBeenCalled();
  });

  it("fails when the connection drops during boot", async () => {
    const { result } = boot({ isOnline: () => true, probe: () => new Promise(() => {}) });
    dom.win.dispatchEvent(new Event("offline"));
    await expect(result).rejects.toThrow(OFFLINE_MESSAGE);
  });

  it("says Infinite Mac can't be reached when the probe fails at the network level", async () => {
    const { result } = boot({
      isOnline: () => true,
      probe: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    await expect(result).rejects.toThrow(UNREACHABLE_MESSAGE);
  });

  it("does not report boot progress after failing, when the frame's error page finishes loading", async () => {
    const { result, labels } = boot({
      isOnline: () => true,
      probe: () => Promise.reject(new TypeError("down")),
    });
    await expect(result).rejects.toThrow(UNREACHABLE_MESSAGE);
    const before = labels.length;
    dom.iframe.dispatchEvent(new Event("load"));
    expect(labels).toHaveLength(before);
  });

  it("does not wait for a slow probe and ignores a failure after the machine loaded", async () => {
    let rejectProbe!: (e: Error) => void;
    const probe = () => new Promise<never>((_, rej) => (rejectProbe = rej));
    const { result } = boot({ isOnline: () => true, probe });
    loaded();
    await expect(result).resolves.toBeUndefined();
    rejectProbe(new TypeError("late"));
    await vi.advanceTimersByTimeAsync(0);
  });

  it("switches the label at the soft timeout and keeps booting", async () => {
    const { result, labels } = boot({
      isOnline: () => true,
      probe: reachable,
      softTimeoutMs: 20_000,
      hardTimeoutMs: 300_000,
    });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(labels).not.toContain(SLOW_LABEL);
    await vi.advanceTimersByTimeAsync(1);
    expect(labels.at(-1)).toBe(SLOW_LABEL);
    // The frame's own load event must not overwrite the slow notice with the cheerful one.
    dom.iframe.dispatchEvent(new Event("load"));
    expect(labels.at(-1)).toBe(SLOW_LABEL);
    loaded();
    await expect(result).resolves.toBeUndefined();
  });

  it("gives up at the hard timeout with a message that says what to do", async () => {
    const { result } = boot({
      isOnline: () => true,
      probe: reachable,
      softTimeoutMs: 1000,
      hardTimeoutMs: 5000,
    });
    const assertion = expect(result).rejects.toThrow(/did not finish loading.*Restart.*pick a PC/);
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
  });

  it("stops its timers once loaded", async () => {
    const { result, labels } = boot({
      isOnline: () => true,
      probe: reachable,
      softTimeoutMs: 1000,
      hardTimeoutMs: 5000,
    });
    loaded();
    await result;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(labels).not.toContain(SLOW_LABEL);
    expect(vi.getTimerCount()).toBe(0);
  });
});
