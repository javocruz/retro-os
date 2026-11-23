import { describe, expect, it } from "vitest";
import { setSoundEnabled, soundEnabled } from "./sound";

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
