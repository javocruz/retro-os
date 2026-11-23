import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { V86_VERSION } from "../machines/v86";
import { SYSTEMS_BY_ID } from "../systems";
import { memoryDir } from "./memory-dir.test-helper";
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
});
