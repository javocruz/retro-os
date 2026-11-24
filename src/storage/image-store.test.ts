import { afterEach, describe, expect, it, vi } from "vitest";
import { ImageStore, checkImage, imageKey, metaKey } from "./image-store";
import { NewerFormatError } from "./opfs";
import { memoryDir } from "./memory-dir.test-helper";

const MB = 1024 * 1024;

describe("checkImage", () => {
  it("accepts a plausible hard-disk image", () => {
    expect(checkImage({ name: "win98.img", size: 300 * MB })).toEqual({ ok: true });
  });

  it("rejects empty files, archives, odd sizes and tiny files", () => {
    expect(checkImage({ name: "a.img", size: 0 }).ok).toBe(false);
    expect(checkImage({ name: "win98.zip", size: 300 * MB }).ok).toBe(false);
    expect(checkImage({ name: "a.img", size: 300 * MB + 3 }).ok).toBe(false);
    expect(checkImage({ name: "a.img", size: 512 }).ok).toBe(false);
  });

  it("lets an ISO be small, at least 32 KiB, and blocks sizes that cut a 512-byte sector", () => {
    expect(checkImage({ name: "a.iso", size: 64 * 1024 }, "iso")).toEqual({ ok: true });
    expect(checkImage({ name: "a.iso", size: 16 * 1024 }, "iso").ok).toBe(false);
    expect(checkImage({ name: "a.iso", size: 64 * 1024 + 100 }, "iso").ok).toBe(false);
    expect(checkImage({ name: "a.zip", size: 64 * 1024 }, "iso").ok).toBe(false);
  });

  it("only warns about an ISO that is a multiple of 512 but not of 2048", () => {
    const check = checkImage({ name: "a.iso", size: 64 * 1024 + 512 }, "iso");
    expect(check).toMatchObject({ ok: true });
    expect((check as { warning?: string }).warning).toMatch(/2048-byte sectors/);
  });

  it("accepts a fixed VHD at disk size, and leaves converted formats to the converter", () => {
    expect(checkImage({ name: "a.vhd", size: 4 * MB + 512 }, "vhd-fixed")).toEqual({ ok: true });
    expect(checkImage({ name: "a.vdi", size: 12345 }, "vdi")).toEqual({ ok: true });
    expect(checkImage({ name: "a.vdi", size: 0 }, "vdi").ok).toBe(false);
  });
});

/** A stand-in for navigator.locks that runs requests for one name one at a time and records the names. */
function fakeLocks() {
  const tails = new Map<string, Promise<unknown>>();
  const names: string[] = [];
  const request = vi.fn(<T>(name: string, fn: () => Promise<T>) => {
    names.push(name);
    const run = (tails.get(name) ?? Promise.resolve()).then(fn, fn);
    tails.set(
      name,
      run.catch(() => undefined),
    );
    return run;
  });
  vi.stubGlobal("navigator", { locks: { request } });
  return { names };
}

describe("ImageStore", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("takes the per-system lock for save, touch and remove", async () => {
    const { names } = fakeLocks();
    const { dir } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "a.img"));
    await store.touch("windows-98");
    await store.remove("windows-98");
    expect(names).toEqual(Array(3).fill("retroos:storage:windows-98"));
  });

  it("does not bring an image back when a touch from before its delete runs late", async () => {
    fakeLocks();
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "a.img"));
    await Promise.all([store.remove("windows-98"), store.touch("windows-98")]);
    expect(files.size).toBe(0);
  });

  it("saves, reads back and removes an image", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    const file = new File([new Uint8Array(2048).fill(7)], "win98.img");

    const meta = await store.save("windows-98", file);
    expect(meta).toMatchObject({ systemId: "windows-98", name: "win98.img", size: 2048 });

    const got = await store.get("windows-98");
    expect(got?.meta.name).toBe("win98.img");
    expect(got?.file.size).toBe(2048);

    await store.remove("windows-98");
    expect(await store.get("windows-98")).toBeUndefined();
    expect(files.size).toBe(0);
  });

  it("returns nothing for a system with no image", async () => {
    const { dir } = memoryDir();
    expect(await new ImageStore(async () => dir).get("windows-95")).toBeUndefined();
  });

  it("treats a half-written copy as missing", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-95", new File([new Uint8Array(4096)], "w95.img"));
    files.set(imageKey("windows-95"), new Uint8Array(100));
    expect(await store.get("windows-95")).toBeUndefined();
  });

  it("refuses ids that could escape the directory", async () => {
    const { dir } = memoryDir();
    await expect(new ImageStore(async () => dir).get("../x")).rejects.toThrow(/Unsafe/);
  });

  it("upgrades v0 metadata on read and writes it back", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "w98.img"));
    const v0 = { systemId: "windows-98", name: "w98.img", size: 2048, savedAt: "2026-11-01T10:00:00.000Z" };
    files.set(metaKey("windows-98"), new TextEncoder().encode(JSON.stringify(v0)));

    const got = await store.get("windows-98");
    expect(got?.meta).toMatchObject({ v: 2, media: "hdd", lastUsedAt: v0.savedAt });
    expect(JSON.parse(new TextDecoder().decode(files.get(metaKey("windows-98"))))).toMatchObject({
      v: 2,
      media: "hdd",
      lastUsedAt: v0.savedAt,
    });
  });

  it("leaves metadata from a newer version untouched, and refuses to overwrite it", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "w98.img"));
    const future = new TextEncoder().encode(JSON.stringify({ v: 7, whatever: true }));
    files.set(metaKey("windows-98"), future);
    const before = new Uint8Array(files.get(imageKey("windows-98"))!);

    expect(await store.get("windows-98")).toBeUndefined();
    await store.touch("windows-98");
    await expect(store.save("windows-98", new File([new Uint8Array(512)], "x.img"))).rejects.toBeInstanceOf(
      NewerFormatError,
    );
    expect(files.get(metaKey("windows-98"))).toEqual(future);
    expect(files.get(imageKey("windows-98"))).toEqual(before);
  });

  it("treats garbage metadata as missing", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "w98.img"));
    files.set(metaKey("windows-98"), new TextEncoder().encode("{not json"));
    expect(await store.get("windows-98")).toBeUndefined();
  });

  it("touch moves lastUsedAt forward and keeps savedAt", async () => {
    const { dir } = memoryDir();
    const store = new ImageStore(async () => dir);
    const saved = await store.save("windows-95", new File([new Uint8Array(1024)], "a.img"));
    await new Promise((r) => setTimeout(r, 5));
    await store.touch("windows-95");
    const got = await store.get("windows-95");
    expect(got?.meta.savedAt).toBe(saved.savedAt);
    expect(Date.parse(got!.meta.lastUsedAt)).toBeGreaterThan(Date.parse(saved.lastUsedAt));
  });

  it("keeps the previous image when replacing it fails part-way", async () => {
    const { dir } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048).fill(1)], "old.img"));
    const broken = new File([new Uint8Array(4096)], "new.img");
    Object.defineProperty(broken, "stream", {
      value: () =>
        new ReadableStream({
          pull(controller) {
            controller.error(new DOMException("full", "QuotaExceededError"));
          },
        }),
    });

    await expect(store.save("windows-98", broken)).rejects.toThrow();
    const got = await store.get("windows-98");
    expect(got?.meta.name).toBe("old.img");
    expect(got?.file.size).toBe(2048);
  });

  it("still removes the half-written data of a first save that fails", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    const broken = new File([new Uint8Array(4096)], "new.img");
    Object.defineProperty(broken, "stream", {
      value: () =>
        new ReadableStream({
          pull(controller) {
            controller.error(new Error("nope"));
          },
        }),
    });
    await expect(store.save("windows-98", broken)).rejects.toThrow();
    expect(files.size).toBe(0);
  });

  it("lists images, including orphaned data, and removes by system", async () => {
    const { dir, files } = memoryDir();
    const store = new ImageStore(async () => dir);
    await store.save("windows-98", new File([new Uint8Array(2048)], "w98.img"));
    files.set(imageKey("windows-3.1"), new Uint8Array(512)); // data without metadata
    files.set(".probe", new Uint8Array(1));

    const items = await store.list();
    expect(items.map((i) => [i.systemId, i.size, i.meta?.name])).toEqual([
      ["windows-3.1", 512, undefined],
      ["windows-98", 2048, "w98.img"],
    ]);

    await store.remove("windows-3.1");
    expect((await store.list()).map((i) => i.systemId)).toEqual(["windows-98"]);
  });
});
