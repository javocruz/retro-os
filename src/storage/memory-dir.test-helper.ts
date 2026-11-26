import type { DirectoryLike } from "./opfs";

type Chunk = Uint8Array | ArrayBuffer | string;

/** In-memory stand-in for an OPFS directory: just enough of the API for the stores. Tests only. */
export function memoryDir() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  /** Last write time per file, set when written through the directory API; files put straight into `files` count as old (0). */
  const modified = new Map<string, number>();
  const toBytes = (chunk: Chunk) =>
    typeof chunk === "string"
      ? new TextEncoder().encode(chunk)
      : chunk instanceof ArrayBuffer
        ? new Uint8Array(chunk)
        : chunk;
  const dir = {
    async getFileHandle(name: string, opts?: { create?: boolean }) {
      if (!files.has(name)) {
        if (!opts?.create) throw new DOMException("missing", "NotFoundError");
        files.set(name, new Uint8Array());
      }
      return {
        async getFile() {
          return new File([files.get(name)!], name, { lastModified: modified.get(name) ?? 0 });
        },
        async createWritable() {
          const chunks: Uint8Array[] = [];
          const sink = new WritableStream<Chunk>({
            write(chunk) {
              chunks.push(toBytes(chunk));
            },
            close() {
              const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
              let at = 0;
              for (const c of chunks) {
                out.set(c, at);
                at += c.length;
              }
              files.set(name, out);
              modified.set(name, Date.now());
            },
          });
          // Like the real FileSystemWritableFileStream: usable as a pipe target or via write()/close().
          let writer: WritableStreamDefaultWriter<Chunk> | undefined;
          return Object.assign(sink, {
            write: async (data: Chunk) => {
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
    async *keys() {
      yield* [...files.keys()];
    },
    async removeEntry(name: string) {
      modified.delete(name);
      if (!files.delete(name)) throw new DOMException("missing", "NotFoundError");
    },
  };
  return { files, modified, dir: dir as unknown as DirectoryLike };
}
