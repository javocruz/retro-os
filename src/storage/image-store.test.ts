import { describe, expect, it } from "vitest";
import { ImageStore, checkImage, imageKey } from "./image-store";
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
});

describe("ImageStore", () => {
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
});
