/**
 * Bring-your-own disk images (HANDBOOK 5, option 2). The visitor's file is copied into the browser's Origin
 * Private File System (OPFS) so it survives reloads; it is never uploaded anywhere. OPFS hands back a `File`,
 * which v86 reads in slices, so even large images never have to fit in memory.
 */

import type { DiskFormat, DiskMedia } from "./disk-format";
import { isNumber, isString, migrateMeta, type MigrationStep } from "./migrate";
import {
  assertNotNewer,
  listItems,
  opfsDir,
  readMeta,
  removeQuietly,
  safeId,
  withStorageLock,
  writeJson,
  type DirectoryLike,
  type StoredItem,
} from "./opfs";

export type { DirectoryLike } from "./opfs";

export type StoredImage = {
  /** Schema version of this file; see IMAGE_STEPS. */
  v: 2;
  systemId: string;
  name: string;
  size: number;
  savedAt: string;
  /** Last time this image booted a machine; storage cleanup orders by it. */
  lastUsedAt: string;
  /** Which drive the guest gets it in; an ISO boots as a CD-ROM. */
  media: DiskMedia;
};

/** Step `i` upgrades version `i` to `i + 1`; append one to introduce a new version. */
const IMAGE_STEPS: readonly MigrationStep[] = [
  (m) => ({ ...m, lastUsedAt: m.savedAt }),
  // Before ISO support every image was a hard disk.
  (m) => ({ ...m, media: "hdd" }),
];

export const migrateImageMeta = (raw: unknown) => migrateMeta<StoredImage>(raw, IMAGE_STEPS, isStoredImage);

export type ImageCheck = { ok: true; warning?: string } | { ok: false; reason: string };

const ARCHIVE = /\.(zip|7z|rar|gz|tgz|xz|bz2|sit|hqx)$/i;
const MIN_HARD_DISK = 1024 * 1024;
const MIN_ISO = 32 * 1024;

/**
 * Catch the common wrong picks before we copy hundreds of megabytes. Pure, so it is unit-tested. `format` is
 * what inspectDisk found; containers we convert-or-refuse only get the first two checks.
 */
export function checkImage(file: { name: string; size: number }, format: DiskFormat = "raw"): ImageCheck {
  if (file.size === 0) return { ok: false, reason: "That file is empty." };
  if (ARCHIVE.test(file.name)) {
    return {
      ok: false,
      reason: "That looks like an archive. Unpack it first and pick the disk image inside.",
    };
  }
  if (format === "iso") {
    // CD sectors are 2048 bytes; the first 16 are reserved, so a real image is at least 32 KiB.
    if (file.size % 512 !== 0 || file.size < MIN_ISO) {
      return {
        ok: false,
        reason: "That CD image is damaged or incomplete (it is too small or cut off mid-sector).",
      };
    }
    // Some tools pad images to 512 bytes; the CD drive still reads them, so warn instead of refusing.
    if (file.size % 2048 !== 0) {
      return {
        ok: true,
        warning:
          "This CD image's size isn't a whole number of 2048-byte sectors, so it may be cut short. It may still work.",
      };
    }
    return { ok: true };
  }
  if (format !== "raw" && format !== "vhd-fixed") return { ok: true };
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

  save(systemId: string, file: File, media: DiskMedia = "hdd"): Promise<StoredImage> {
    return withStorageLock(systemId, () => this.#save(systemId, file, media));
  }

  async #save(systemId: string, file: File, media: DiskMedia): Promise<StoredImage> {
    const dir = await this.#root();
    await assertNotNewer(dir, metaKey(systemId), migrateImageMeta);
    const previous = await readMeta(dir, metaKey(systemId), migrateImageMeta);
    const handle = await dir.getFileHandle(imageKey(systemId), { create: true });
    const writable = await handle.createWritable();
    try {
      await file.stream().pipeTo(writable);
    } catch (err) {
      // A failed write leaves the previous copy intact (the browser swaps the new bytes in only on close), so
      // while that copy has metadata it is still a good image and must stay. Only a first-time save is junk.
      if (previous?.kind !== "ok") await removeQuietly(dir, imageKey(systemId));
      throw err;
    }
    const now = new Date().toISOString();
    const meta: StoredImage = {
      v: 2,
      systemId,
      name: file.name,
      size: file.size,
      savedAt: now,
      lastUsedAt: now,
      media,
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
  touch(systemId: string): Promise<void> {
    return withStorageLock(systemId, async () => {
      try {
        const dir = await this.#root();
        // Read inside the lock: a delete or re-save from another tab may have changed it since we were asked.
        const read = await readMeta(dir, metaKey(systemId), migrateImageMeta);
        if (read?.kind === "ok") {
          await writeJson(dir, metaKey(systemId), { ...read.meta, lastUsedAt: new Date().toISOString() });
        }
      } catch {
        // not worth surfacing
      }
    });
  }

  /** Every image in the folder, orphaned ones included. */
  async list(): Promise<StoredItem<StoredImage>[]> {
    return listItems(await this.#root(), "img", migrateImageMeta);
  }

  remove(systemId: string): Promise<void> {
    return withStorageLock(systemId, async () => {
      const dir = await this.#root();
      await removeQuietly(dir, imageKey(systemId), metaKey(systemId));
    });
  }
}

export const imageKey = (systemId: string) => `${safeId(systemId)}.img`;
export const metaKey = (systemId: string) => `${safeId(systemId)}.json`;

function isStoredImage(o: Record<string, unknown>): o is Record<string, unknown> & StoredImage {
  return (
    o.v === 2 &&
    isString(o.systemId) &&
    isString(o.name) &&
    isNumber(o.size) &&
    isString(o.savedAt) &&
    isString(o.lastUsedAt) &&
    (o.media === "hdd" || o.media === "cdrom")
  );
}
