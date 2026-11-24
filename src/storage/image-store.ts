/**
 * Bring-your-own disk images (HANDBOOK 5, option 2). The visitor's file is copied into the browser's Origin
 * Private File System (OPFS) so it survives reloads; it is never uploaded anywhere. OPFS hands back a `File`,
 * which v86 reads in slices, so even large images never have to fit in memory.
 */

import { isNumber, isString, migrateMeta, type MigrationStep } from "./migrate";
import {
  assertNotNewer,
  listItems,
  opfsDir,
  readMeta,
  removeQuietly,
  safeId,
  writeJson,
  type DirectoryLike,
  type StoredItem,
} from "./opfs";

export type { DirectoryLike } from "./opfs";

export type StoredImage = {
  /** Schema version of this file; see IMAGE_STEPS. */
  v: 1;
  systemId: string;
  name: string;
  size: number;
  savedAt: string;
  /** Last time this image booted a machine; storage cleanup orders by it. */
  lastUsedAt: string;
};

/** Step `i` upgrades version `i` to `i + 1`; append one to introduce a new version. */
const IMAGE_STEPS: readonly MigrationStep[] = [(m) => ({ ...m, lastUsedAt: m.savedAt })];

export const migrateImageMeta = (raw: unknown) => migrateMeta<StoredImage>(raw, IMAGE_STEPS, isStoredImage);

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
    await assertNotNewer(dir, metaKey(systemId), migrateImageMeta);
    const handle = await dir.getFileHandle(imageKey(systemId), { create: true });
    const writable = await handle.createWritable();
    try {
      await file.stream().pipeTo(writable);
    } catch (err) {
      await removeQuietly(dir, imageKey(systemId));
      throw err;
    }
    const now = new Date().toISOString();
    const meta: StoredImage = {
      v: 1,
      systemId,
      name: file.name,
      size: file.size,
      savedAt: now,
      lastUsedAt: now,
    };
    await writeJson(dir, metaKey(systemId), meta);
    return meta;
  }

  async get(systemId: string): Promise<{ file: File; meta: StoredImage } | undefined> {
    const dir = await this.#root();
    const read = await readMeta(dir, metaKey(systemId), migrateImageMeta);
    if (read?.kind !== "ok") return undefined;
    const meta = read.meta;
    try {
      const file = await (await dir.getFileHandle(imageKey(systemId))).getFile();
      // A half-written copy (tab closed mid-save) has the wrong size: treat it as missing.
      if (file.size !== meta.size) return undefined;
      return { file, meta };
    } catch {
      return undefined;
    }
  }

  /** Record that this image just booted a machine. Best effort: a failed write never stops a boot. */
  async touch(systemId: string): Promise<void> {
    try {
      const dir = await this.#root();
      const read = await readMeta(dir, metaKey(systemId), migrateImageMeta);
      if (read?.kind === "ok") {
        await writeJson(dir, metaKey(systemId), { ...read.meta, lastUsedAt: new Date().toISOString() });
      }
    } catch {
      // not worth surfacing
    }
  }

  /** Every image in the folder, orphaned ones included. */
  async list(): Promise<StoredItem<StoredImage>[]> {
    return listItems(await this.#root(), "img", migrateImageMeta);
  }

  async remove(systemId: string): Promise<void> {
    const dir = await this.#root();
    await removeQuietly(dir, imageKey(systemId), metaKey(systemId));
  }
}

export const imageKey = (systemId: string) => `${safeId(systemId)}.img`;
export const metaKey = (systemId: string) => `${safeId(systemId)}.json`;

function isStoredImage(o: Record<string, unknown>): o is Record<string, unknown> & StoredImage {
  return (
    o.v === 1 &&
    isString(o.systemId) &&
    isString(o.name) &&
    isNumber(o.size) &&
    isString(o.savedAt) &&
    isString(o.lastUsedAt)
  );
}
