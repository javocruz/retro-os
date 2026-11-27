import { afterEach, describe, expect, it, vi } from "vitest";
import { playCrt, setSoundEnabled, soundEnabled } from "./sound";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("sound preference", () => {
  it("is on by default and remembers being turned off", () => {
    const storage = memoryStorage();
    expect(soundEnabled(storage)).toBe(true);
    setSoundEnabled(false, storage);
    expect(soundEnabled(storage)).toBe(false);
    setSoundEnabled(true, storage);
    expect(soundEnabled(storage)).toBe(true);
  });

  it("never throws when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(soundEnabled(blocked)).toBe(true);
    expect(() => setSoundEnabled(false, blocked)).not.toThrow();
  });

  it("treats missing storage as on", () => {
    expect(soundEnabled(undefined)).toBe(true);
  });
});

/** Records every node the sound graph creates; AudioParams accept any scheduling call. */
function fakeAudioContext() {
  const created: string[] = [];
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() });
  const node = (kind: string) => {
    created.push(kind);
    const n: Record<string, unknown> = {
      gain: param(),
      frequency: param(),
      Q: param(),
      connect: (next: unknown) => next,
      start: vi.fn(),
      stop: vi.fn(),
    };
    return n;
  };
  class FakeContext {
    static instances = 0;
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    constructor() {
      FakeContext.instances++;
    }
    resume = () => Promise.resolve();
    createGain = () => node("gain");
    createOscillator = () => node("oscillator");
    createBiquadFilter = () => node("filter");
    createBufferSource = () => node("noise");
    createBuffer = (_channels: number, length: number) => {
      const data = new Float32Array(length);
      return { getChannelData: () => data };
    };
  }
  return { FakeContext, created };
}

describe("playCrt", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("builds a thump and a burst of static, reusing one AudioContext", () => {
    const { FakeContext, created } = fakeAudioContext();
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("localStorage", undefined);
    playCrt("on");
    playCrt("off");
    expect(created.filter((k) => k === "oscillator")).toHaveLength(2);
    expect(created.filter((k) => k === "noise")).toHaveLength(2);
    expect(FakeContext.instances).toBe(1);
  });

  it("stays silent when the visitor turned sound off", () => {
    const { FakeContext, created } = fakeAudioContext();
    vi.stubGlobal("AudioContext", FakeContext);
    vi.stubGlobal("localStorage", { getItem: () => "off" });
    playCrt("on");
    expect(created).toEqual([]);
  });

  it("never throws when Web Audio fails", () => {
    vi.stubGlobal("localStorage", undefined);
    vi.stubGlobal(
      "AudioContext",
      class {
        constructor() {
          throw new Error("NotAllowedError");
        }
      },
    );
    expect(() => playCrt("on")).not.toThrow();
  });
});
