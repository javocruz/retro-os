import { describe, expect, it } from "vitest";
import { ImageStore, checkImage, imageKey, type DirectoryLike } from "./image-store";

/** In-memory stand-in for an OPFS directory: just enough of the API for ImageStore. */
function memoryDir() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const dir = {
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new DOMException("missing", "NotFoundError");
        files.set(name, new Uint8Array());
      }
      return {
        async getFile() {
          return new File([files.get(name)!], name);
        },
        async createWritable() {
          const chunks: Uint8Array[] = [];
          const sink = new WritableStream<Uint8Array | string>({
            write(chunk) {
              chunks.push(typeof chunk === "string" ? new TextEncoder().encode(chunk) : chunk);
            },
            close() {
              files.set(name, new Uint8Array(chunks.flatMap((c) => [...c])));
            },
          });
          // Like the real FileSystemWritableFileStream: usable as a pipe target or via write()/close().
          let writer: WritableStreamDefaultWriter<Uint8Array | string> | undefined;
          return Object.assign(sink, {
            write: async (data: string) => {
              writer ??= sink.getWriter();
              await writer.write(data);
            },
            close: async () => {
              writer ??= sink.getWriter();
              await writer.close();
            },
          });
        },
      };
    },
    async removeEntry(name: string) {
      if (!files.delete(name)) throw new DOMException("missing", "NotFoundError");
    },
  };
  return { files, dir: dir as unknown as DirectoryLike };
}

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
