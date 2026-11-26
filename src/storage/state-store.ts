/**
 * Saved machine states (HANDBOOK 6.4): when a visitor powers off or leaves a PC, its whole state is kept in
 * OPFS so the next Power on resumes where they left off. A state only restores correctly onto the same disk
 * image, memory size and emulator version, so each one carries a fingerprint of those; a mismatch is
 * discarded rather than restored into a corrupt machine.
 */
import type { SystemSpec } from "../machines/types";
import { V86_VERSION } from "../machines/v86";
import type { StoredImage } from "./image-store";
import { isNumber, isString, migrateMeta, type MigrationStep } from "./migrate";
import {
  assertNotNewer,
  listItems,
  opfsDir,
  readFile,
  readMeta,
  removeQuietly,
  safeId,
  withStorageLock,
  writeFile,
  writeJson,
  type DirectoryLike,
  type StoredItem,
} from "./opfs";
import { chooseEvictions, shortfall, type StorageEstimate } from "./quota";

export type SavedState = {
  /** Schema version of this file; see STATE_STEPS. */
  v: 1;
  systemId: string;
  fingerprint: string;
  size: number;
  savedAt: string;
  /** Last time this state resumed a machine; storage cleanup evicts the least recently used first. */
  lastUsedAt: string;
};

/** Step `i` upgrades version `i` to `i + 1`; append one to introduce a new version. */
const STATE_STEPS: readonly MigrationStep[] = [(m) => ({ ...m, lastUsedAt: m.savedAt })];

export const migrateStateMeta = (raw: unknown) => migrateMeta<SavedState>(raw, STATE_STEPS, isSavedState);

/** Identity of everything a state depends on. Pure, so it is unit-tested. */
export function stateFingerprint(
  spec: SystemSpec,
  image?: Pick<StoredImage, "name" | "size" | "savedAt"> & Partial<Pick<StoredImage, "media">>,
): string {
  if (spec.engine.kind !== "v86") throw new Error(`${spec.id} cannot save its state`);
  const { memoryMb, vgaMemoryMb, drive } = spec.engine;
  // Media is appended only for CDs, so states saved with hard-disk images keep matching.
  const disk = image
    ? `own:${image.name}:${image.size}:${image.savedAt}${image.media === "cdrom" ? ":cdrom" : ""}`
    : `hosted:${spec.engine.image?.url}:${spec.engine.image?.size}`;
  return [spec.id, `v86@${V86_VERSION}`, `mem:${memoryMb}/${vgaMemoryMb}`, drive, disk].join("|");
}

/** A state file without metadata younger than this may still be being saved by another tab. */
export const IN_FLIGHT_MS = 10 * 60_000;

export class StateStore {
  #root: () => Promise<DirectoryLike>;

  constructor(root: () => Promise<DirectoryLike> = () => opfsDir("states")) {
    this.#root = root;
  }

  save(systemId: string, fingerprint: string, state: ArrayBuffer): Promise<SavedState> {
    return withStorageLock(systemId, () => this.#save(systemId, fingerprint, state));
  }

  async #save(systemId: string, fingerprint: string, state: ArrayBuffer): Promise<SavedState> {
    const dir = await this.#root();
    await assertNotNewer(dir, metaKey(systemId), migrateStateMeta);
    // Write the state first and the metadata last, so a half-written state is never trusted.
    await removeQuietly(dir, metaKey(systemId));
    await writeFile(dir, stateKey(systemId), state);
    const now = new Date().toISOString();
    const meta: SavedState = {
      v: 1,
      systemId,
      fingerprint,
      size: state.byteLength,
      savedAt: now,
      lastUsedAt: now,
    };
    await writeJson(dir, metaKey(systemId), meta);
    return meta;
  }

  /** Metadata only (cheap): for the panel's "resumes where you left off" line. */
  async peek(systemId: string, fingerprint: string): Promise<SavedState | undefined> {
    const dir = await this.#root();
    const read = await readMeta(dir, metaKey(systemId), migrateStateMeta);
    // Newer-format or unreadable metadata: not usable here, and not ours to delete.
    if (read?.kind !== "ok") return undefined;
    const meta = read.meta;
    if (meta.fingerprint !== fingerprint) {
      // Re-check under the lock: another tab may have just saved a state that does match.
      await withStorageLock(systemId, async () => {
        const again = await readMeta(dir, metaKey(systemId), migrateStateMeta);
        if (again?.kind === "ok" && again.meta.fingerprint !== fingerprint) {
          await removeQuietly(dir, stateKey(systemId), metaKey(systemId));
        }
      });
      return undefined;
    }
    return meta;
  }

  async load(systemId: string, fingerprint: string): Promise<ArrayBuffer | undefined> {
    const meta = await this.peek(systemId, fingerprint);
    if (!meta) return undefined;
    const file = await readFile(await this.#root(), stateKey(systemId));
    if (!file || file.size !== meta.size) return undefined;
    // Loading is "use": it keeps a state a visitor keeps resuming from being evicted first.
    await this.#touch(systemId, meta);
    return file.arrayBuffer();
  }

  #touch(systemId: string, meta: SavedState): Promise<void> {
    return withStorageLock(systemId, async () => {
      try {
        const dir = await this.#root();
        // Another tab may have replaced or deleted this state since we read it; only stamp the one we used.
        const read = await readMeta(dir, metaKey(systemId), migrateStateMeta);
        if (read?.kind !== "ok" || read.meta.savedAt !== meta.savedAt) return;
        await writeJson(dir, metaKey(systemId), { ...read.meta, lastUsedAt: new Date().toISOString() });
      } catch {
        // not worth surfacing
      }
    });
  }

  /** Every saved state in the folder, orphaned ones included. */
  async list(): Promise<StoredItem<SavedState>[]> {
    return listItems(await this.#root(), "state", migrateStateMeta);
  }

  /**
   * Make room for a state of `bytes` bytes by deleting other systems' states, least recently used first.
   * Disk images are never touched. Returns the evicted system ids, or `ok: false` (and deletes nothing) when
   * even every other state wouldn't be enough. Without an estimate there is nothing to decide, so it is ok.
   */
  async makeRoom(
    systemId: string,
    bytes: number,
    estimate: StorageEstimate | undefined,
  ): Promise<{ ok: boolean; evicted: string[] }> {
    const items = await this.list();
    // Saving replaces this system's own state, which frees its bytes.
    const own = items.find((i) => i.systemId === systemId)?.size ?? 0;
    const needed = shortfall(estimate, Math.max(0, bytes - own));
    if (needed === 0) return { ok: true, evicted: [] };
    // Orphaned or unreadable states are junk and go first; newer-format ones are not ours to delete. A state with
    // no metadata that was written moments ago is another tab's save in progress (the metadata is written last),
    // so it is left alone.
    const now = Date.now();
    const candidates = items.flatMap((i) =>
      i.newer || (!i.meta && now - i.modifiedAt < IN_FLIGHT_MS)
        ? []
        : [{ systemId: i.systemId, size: i.size, lastUsedAt: i.meta?.lastUsedAt ?? "" }],
    );
    const { evict, enough } = chooseEvictions(candidates, systemId, needed);
    if (!enough) return { ok: false, evicted: [] };
    const orphans = new Set(candidates.filter((c) => c.lastUsedAt === "").map((c) => c.systemId));
    const evicted: string[] = [];
    let complete = true;
    for (const id of evict) {
      // A state that looked like junk may have just become a finished save in another tab.
      if (orphans.has(id) ? await this.#removeIfOrphan(id) : (await this.remove(id), true)) evicted.push(id);
      else complete = false;
    }
    return { ok: complete, evicted };
  }

  /** Delete a state only if, under the lock, it still has no metadata and hasn't been written lately. */
  #removeIfOrphan(systemId: string): Promise<boolean> {
    return withStorageLock(systemId, async () => {
      const dir = await this.#root();
      if ((await readMeta(dir, metaKey(systemId), migrateStateMeta)) !== undefined) return false;
      const data = await readFile(dir, stateKey(systemId));
      if (data && Date.now() - data.lastModified < IN_FLIGHT_MS) return false;
      await removeQuietly(dir, stateKey(systemId), metaKey(systemId));
      return true;
    });
  }

  remove(systemId: string): Promise<void> {
    return withStorageLock(systemId, async () => {
      await removeQuietly(await this.#root(), stateKey(systemId), metaKey(systemId));
    });
  }
}

const stateKey = (systemId: string) => `${safeId(systemId)}.state`;
const metaKey = (systemId: string) => `${safeId(systemId)}.json`;

function isSavedState(o: Record<string, unknown>): o is Record<string, unknown> & SavedState {
  return (
    o.v === 1 &&
    isString(o.systemId) &&
    isString(o.fingerprint) &&
    isNumber(o.size) &&
    isString(o.savedAt) &&
    isString(o.lastUsedAt)
  );
}
