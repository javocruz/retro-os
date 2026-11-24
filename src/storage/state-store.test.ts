import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { V86_VERSION } from "../machines/v86";
import { SYSTEMS_BY_ID } from "../systems";
import { memoryDir } from "./memory-dir.test-helper";
import { NewerFormatError } from "./opfs";
import { StateStore, stateFingerprint } from "./state-store";

const freedos = SYSTEMS_BY_ID.get("freedos")!;
const win98 = SYSTEMS_BY_ID.get("windows-98")!;
const image = { name: "win98.img", size: 300 * 1024 * 1024, savedAt: "2026-11-23T01:00:00.000Z" };

describe("stateFingerprint", () => {
  it("changes when the disk, memory or emulator changes", () => {
    const base = stateFingerprint(win98, image);
    expect(stateFingerprint(win98, { ...image, savedAt: "2026-11-24T00:00:00.000Z" })).not.toBe(base);
    expect(stateFingerprint(win98, { ...image, size: image.size + 512 })).not.toBe(base);
    expect(
      stateFingerprint({ ...win98, engine: { ...win98.engine, memoryMb: 64 } } as typeof win98, image),
    ).not.toBe(base);
    expect(base).toContain(`v86@${V86_VERSION}`);
  });

  it("tells a CD image from a hard disk with the same identity, and leaves hard-disk fingerprints alone", () => {
    const base = stateFingerprint(win98, image);
    expect(stateFingerprint(win98, { ...image, media: "hdd" })).toBe(base);
    expect(stateFingerprint(win98, { ...image, media: "cdrom" })).not.toBe(base);
  });

  it("uses the hosted image for free systems", () => {
    expect(stateFingerprint(freedos)).toContain("hosted:/free-images/freedos722.img");
  });

  it("refuses systems that cannot save state", () => {
    expect(() => stateFingerprint(SYSTEMS_BY_ID.get("macos-8.1")!)).toThrow();
  });

  it("names the v86 version that is actually installed", () => {
    const pkg = JSON.parse(readFileSync("node_modules/v86/package.json", "utf8")) as { version: string };
    expect(pkg.version.startsWith(V86_VERSION)).toBe(true);
  });
});

describe("StateStore", () => {
  it("round-trips a state", async () => {
    const { dir } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    const state = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    await store.save("freedos", fp, state);
    expect((await store.peek("freedos", fp))?.size).toBe(5);
    expect(new Uint8Array((await store.load("freedos", fp))!)).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });

  it("discards a state whose fingerprint no longer matches", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    await store.save("windows-98", stateFingerprint(win98, image), new ArrayBuffer(8));
    const otherDisk = stateFingerprint(win98, { ...image, savedAt: "2026-12-01T00:00:00.000Z" });
    expect(await store.load("windows-98", otherDisk)).toBeUndefined();
    expect(files.size).toBe(0);
  });

  it("ignores a state that was cut short", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    await store.save("freedos", fp, new ArrayBuffer(64));
    files.set("freedos.state", new Uint8Array(10));
    expect(await store.load("freedos", fp)).toBeUndefined();
  });

  it("removes a state", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    await store.save("freedos", "fp", new ArrayBuffer(4));
    await store.remove("freedos");
    expect(files.size).toBe(0);
  });

  it("upgrades v0 metadata and writes it back", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    await store.save("freedos", fp, new ArrayBuffer(4));
    const v0 = { systemId: "freedos", fingerprint: fp, size: 4, savedAt: "2026-11-02T10:00:00.000Z" };
    files.set("freedos.json", new TextEncoder().encode(JSON.stringify(v0)));

    expect(await store.peek("freedos", fp)).toMatchObject({ v: 1, lastUsedAt: v0.savedAt });
    expect(JSON.parse(new TextDecoder().decode(files.get("freedos.json")))).toMatchObject({ v: 1 });
  });

  it("does not delete or overwrite a state written by a newer version", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    await store.save("freedos", fp, new ArrayBuffer(4));
    const future = new TextEncoder().encode(JSON.stringify({ v: 5, fingerprint: "other" }));
    files.set("freedos.json", future);

    expect(await store.peek("freedos", fp)).toBeUndefined();
    expect(await store.load("freedos", fp)).toBeUndefined();
    await expect(store.save("freedos", fp, new ArrayBuffer(8))).rejects.toBeInstanceOf(NewerFormatError);
    expect(files.get("freedos.json")).toEqual(future);
    expect(files.has("freedos.state")).toBe(true);
  });

  it("treats garbage metadata as no saved state", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    await store.save("freedos", fp, new ArrayBuffer(4));
    files.set("freedos.json", new TextEncoder().encode("garbage"));
    expect(await store.peek("freedos", fp)).toBeUndefined();
    expect(await store.load("freedos", fp)).toBeUndefined();
  });

  it("loading a state for boot updates lastUsedAt", async () => {
    const { dir } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    const saved = await store.save("freedos", fp, new ArrayBuffer(4));
    await new Promise((r) => setTimeout(r, 5));
    await store.load("freedos", fp);
    const after = await store.peek("freedos", fp);
    expect(after?.savedAt).toBe(saved.savedAt);
    expect(Date.parse(after!.lastUsedAt)).toBeGreaterThan(Date.parse(saved.lastUsedAt));
  });

  it("lists states, orphans included", async () => {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    await store.save("freedos", "fp", new ArrayBuffer(4));
    files.set("kolibrios.state", new Uint8Array(9));
    expect((await store.list()).map((i) => [i.systemId, i.size, i.meta?.systemId])).toEqual([
      ["freedos", 4, "freedos"],
      ["kolibrios", 9, undefined],
    ]);
  });
});

describe("StateStore.makeRoom", () => {
  const MB = 1024 * 1024;
  /** Free space exactly `free` bytes on a 500 MB quota (so the margin is 50 MB). */
  const withFree = (free: number) => ({ usage: 500 * MB - free, quota: 500 * MB });

  async function seeded() {
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    for (const [id, size] of [
      ["freedos", 10],
      ["kolibrios", 20],
      ["windows-98", 30],
    ] as const) {
      await store.save(id, "fp", new ArrayBuffer(size));
    }
    const stamp = (id: string, iso: string) => {
      const meta = JSON.parse(new TextDecoder().decode(files.get(`${id}.json`))) as object;
      files.set(`${id}.json`, new TextEncoder().encode(JSON.stringify({ ...meta, lastUsedAt: iso })));
    };
    stamp("kolibrios", "2026-11-01T00:00:00Z");
    stamp("windows-98", "2026-11-02T00:00:00Z");
    stamp("freedos", "2026-11-03T00:00:00Z");
    return { store, files };
  }

  it("does nothing when the state fits or the browser gives no estimate", async () => {
    const { store } = await seeded();
    expect(await store.makeRoom("windows-95", 40, withFree(100 * MB))).toEqual({ ok: true, evicted: [] });
    expect(await store.makeRoom("windows-95", 40, undefined)).toEqual({ ok: true, evicted: [] });
  });

  it("evicts other systems' states, least recently used first, until it fits", async () => {
    const { store, files } = await seeded();
    // 40 bytes plus the 50 MB margin, with 25 bytes too little room.
    const result = await store.makeRoom("windows-95", 40, withFree(50 * MB + 15));
    expect(result).toEqual({ ok: true, evicted: ["kolibrios", "windows-98"] });
    expect([...files.keys()].sort()).toEqual(["freedos.json", "freedos.state"]);
  });

  it("deletes nothing when even every other state would not be enough", async () => {
    const { store, files } = await seeded();
    const before = files.size;
    expect(await store.makeRoom("windows-95", 40, withFree(0))).toEqual({ ok: false, evicted: [] });
    expect(files.size).toBe(before);
  });

  it("counts the bytes its own old state frees, and never evicts it", async () => {
    const { store, files } = await seeded();
    expect(await store.makeRoom("freedos", 10, withFree(50 * MB))).toEqual({ ok: true, evicted: [] });
    // Needs 5 more bytes than are free: the oldest other state goes, freedos stays.
    const result = await store.makeRoom("freedos", 15, withFree(50 * MB - 1));
    expect(result.evicted).toEqual(["kolibrios"]);
    expect(files.has("freedos.state")).toBe(true);
  });

  it("evicts orphaned states before anything else", async () => {
    const { store, files } = await seeded();
    files.set("junk.state", new Uint8Array(50));
    const result = await store.makeRoom("windows-95", 40, withFree(50 * MB + 15));
    expect(result.evicted).toEqual(["junk"]);
  });
});

describe("StateStore.makeRoom and in-flight saves", () => {
  const MB = 1024 * 1024;
  const tight = { usage: 500 * MB - (50 * MB + 15), quota: 500 * MB };
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("leaves a recent state without metadata alone: another tab may be saving it", async () => {
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    // Written through the directory API just now, with no metadata yet (the metadata is written last).
    const w = await (await dir.getFileHandle("other.state", { create: true })).createWritable();
    await w.write(new Uint8Array(50));
    await w.close();

    expect(await store.makeRoom("windows-95", 40, tight)).toEqual({ ok: false, evicted: [] });
    expect(files.has("other.state")).toBe(true);
  });

  it("evicts that same orphan once it has been there for a while", async () => {
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const w = await (await dir.getFileHandle("other.state", { create: true })).createWritable();
    await w.write(new Uint8Array(50));
    await w.close();

    vi.setSystemTime(new Date("2026-11-24T12:11:00Z"));
    expect(await store.makeRoom("windows-95", 40, tight)).toEqual({ ok: true, evicted: ["other"] });
    expect(files.has("other.state")).toBe(false);
  });
});

describe("StateStore across tabs", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** A directory that runs `hook` the first time the state file is opened for reading. */
  function racing(hook: () => Promise<void>) {
    const { dir, files } = memoryDir();
    let armed = false;
    const wrapped = {
      ...dir,
      keys: dir.keys.bind(dir),
      removeEntry: dir.removeEntry.bind(dir),
      async getFileHandle(name: string, opts?: { create?: boolean }) {
        if (armed && name === "freedos.state" && !opts?.create) {
          armed = false;
          await hook();
        }
        return dir.getFileHandle(name, opts);
      },
    } as typeof dir;
    return { dir: wrapped, files, arm: () => (armed = true) };
  }

  it("does not overwrite a newer save with the old metadata when loading touches it", async () => {
    vi.setSystemTime(new Date("2026-11-24T10:00:00Z"));
    const fp = stateFingerprint(freedos);
    const self: { store?: StateStore } = {};
    const race = racing(async () => {
      vi.setSystemTime(new Date("2026-11-24T11:00:00Z"));
      await self.store!.save("freedos", fp, new Uint8Array([9, 9, 9]).buffer);
    });
    const store = new StateStore(async () => race.dir);
    self.store = store;
    await store.save("freedos", fp, new Uint8Array([1, 2, 3]).buffer);
    race.arm();
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    await store.load("freedos", fp);

    const meta = JSON.parse(new TextDecoder().decode(race.files.get("freedos.json"))) as {
      size: number;
      savedAt: string;
    };
    expect(meta.size).toBe(3);
    expect(meta.savedAt).toBe("2026-11-24T11:00:00.000Z");
  });

  it("does not recreate metadata for a state another tab deleted while loading", async () => {
    vi.setSystemTime(new Date("2026-11-24T10:00:00Z"));
    const fp = stateFingerprint(freedos);
    const self: { store?: StateStore } = {};
    const race = racing(async () => {
      await self.store!.remove("freedos");
    });
    const store = new StateStore(async () => race.dir);
    self.store = store;
    await store.save("freedos", fp, new Uint8Array([1, 2, 3]).buffer);
    race.arm();
    await store.load("freedos", fp);
    expect(race.files.has("freedos.json")).toBe(false);
  });

  it("takes the per-system lock for save, remove and touch", async () => {
    const names: string[] = [];
    vi.stubGlobal("navigator", {
      locks: {
        request: <T>(name: string, fn: () => Promise<T>) => {
          names.push(name);
          return fn();
        },
      },
    });
    const { dir } = memoryDir();
    const store = new StateStore(async () => dir);
    const fp = stateFingerprint(freedos);
    await store.save("freedos", fp, new ArrayBuffer(4));
    await store.load("freedos", fp);
    await store.remove("freedos");
    expect(names).toEqual(Array(3).fill("retroos:storage:freedos"));
  });
});

describe("StateStore cleanup under the lock", () => {
  const MB = 1024 * 1024;
  const freedosFp = () => stateFingerprint(freedos);
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  /** navigator.locks whose first request first runs `before` (another tab acting just before we get the lock). */
  function lockWith(before: () => Promise<void>) {
    let inside = false;
    let first = true;
    vi.stubGlobal("navigator", {
      locks: {
        request: async <T>(_name: string, fn: () => Promise<T>) => {
          if (first && !inside) {
            first = false;
            inside = true;
            await before();
            inside = false;
          }
          return fn();
        },
      },
    });
  }

  it("does not delete a state whose metadata appeared after it was picked as an orphan", async () => {
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    const w = await (await dir.getFileHandle("other.state", { create: true })).createWritable();
    await w.write(new Uint8Array(50));
    await w.close();
    vi.setSystemTime(new Date("2026-11-24T12:30:00Z"));
    // Another tab finishes its save (data, then metadata) before we get the lock.
    lockWith(async () => {
      const meta = { v: 1, systemId: "other", fingerprint: "fp", size: 50, savedAt: "x", lastUsedAt: "y" };
      files.set("other.json", new TextEncoder().encode(JSON.stringify(meta)));
    });
    const tight = { usage: 500 * MB - (50 * MB + 15), quota: 500 * MB };
    expect(await store.makeRoom("windows-95", 40, tight)).toEqual({ ok: false, evicted: [] });
    expect(files.has("other.state")).toBe(true);
  });

  it("does not delete a state on a fingerprint mismatch when a matching one was saved meanwhile", async () => {
    vi.setSystemTime(new Date("2026-11-24T12:00:00Z"));
    const { dir, files } = memoryDir();
    const store = new StateStore(async () => dir);
    await store.save("freedos", "old-fingerprint", new Uint8Array([1, 2, 3]).buffer);
    lockWith(async () => {
      await new StateStore(async () => dir).save("freedos", freedosFp(), new Uint8Array([4, 5, 6]).buffer);
    });
    expect(await store.peek("freedos", freedosFp())).toBeUndefined();
    expect(files.has("freedos.state")).toBe(true);
    expect((await store.peek("freedos", freedosFp()))?.size).toBe(3);
  });
});
