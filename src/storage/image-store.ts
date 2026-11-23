/**
 * Bring-your-own disk images (HANDBOOK 5, option 2). The visitor's file is copied into the browser's Origin
 * Private File System (OPFS) so it survives reloads; it is never uploaded anywhere. OPFS hands back a `File`,
 * which v86 reads in slices, so even large images never have to fit in memory.
 */

import { canPersist, opfsDir, readJson, removeQuietly, safeId, writeJson, type DirectoryLike } from "./opfs";

export type { DirectoryLike } from "./opfs";

export type StoredImage = { systemId: string; name: string; size: number; savedAt: string };

export type ImageCheck = { ok: true } | { ok: false; reason: string };

const ARCHIVE = /\.(zip|7z|rar|gz|tgz|xz|bz2|sit|hqx)$/i;
const MIN_HARD_DISK = 1024 * 1024;

/** Catch the common wrong picks before we copy hundreds of megabytes. Pure, so it is unit-tested. */
export function checkImage(file: { name: string; size: number }): ImageCheck {
  if (file.size === 0) return { ok: false, reason: "That file is empty." };
  if (ARCHIVE.test(file.name)) {
    return {
      ok: false,
      reason: "That looks like an archive. Unpack it first and pick the disk image inside.",
    };
  }
  if (file.size % 512 !== 0) {
    return { ok: false, reason: "Disk images are a whole number of 512-byte sectors; this file isn't one." };
  }
  if (file.size < MIN_HARD_DISK) {
    return { ok: false, reason: "That is too small to be a hard disk with Windows installed." };
  }
  return { ok: true };
}

export class ImageStore {
  #root: () => Promise<DirectoryLike>;

  constructor(root: () => Promise<DirectoryLike> = () => opfsDir("images")) {
    this.#root = root;
  }

  async save(systemId: string, file: File): Promise<StoredImage> {
    const dir = await this.#root();
    const handle = await dir.getFileHandle(imageKey(systemId), { create: true });
    const writable = await handle.createWritable();
    try {
      await file.stream().pipeTo(writable);
    } catch (err) {
      await removeQuietly(dir, imageKey(systemId));
      throw err;
    }
    const meta: StoredImage = {
      systemId,
      name: file.name,
      size: file.size,
      savedAt: new Date().toISOString(),
    };
    await writeJson(dir, metaKey(systemId), meta);
    return meta;
  }

  async get(systemId: string): Promise<{ file: File; meta: StoredImage } | undefined> {
    const dir = await this.#root();
    const meta = await readJson(dir, metaKey(systemId));
    if (!isStoredImage(meta)) return undefined;
    try {
      const file = await (await dir.getFileHandle(imageKey(systemId))).getFile();
      // A half-written copy (tab closed mid-save) has the wrong size: treat it as missing.
      if (file.size !== meta.size) return undefined;
      return { file, meta };
    } catch {
      return undefined;
    }
  }

  async remove(systemId: string): Promise<void> {
    const dir = await this.#root();
    await removeQuietly(dir, imageKey(systemId), metaKey(systemId));
  }
}

/** Whether this browser can keep images between visits. */
export const canPersistImages = canPersist;

export const imageKey = (systemId: string) => `${safeId(systemId)}.img`;
export const metaKey = (systemId: string) => `${safeId(systemId)}.json`;

function isStoredImage(v: unknown): v is StoredImage {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.systemId === "string" &&
    typeof o.name === "string" &&
    typeof o.size === "number" &&
    typeof o.savedAt === "string"
  );
}
