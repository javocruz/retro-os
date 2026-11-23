/**
 * Saved machine states (HANDBOOK 6.4): when a visitor powers off or leaves a PC, its whole state is kept in
 * OPFS so the next Power on resumes where they left off. A state only restores correctly onto the same disk
 * image, memory size and emulator version, so each one carries a fingerprint of those; a mismatch is
 * discarded rather than restored into a corrupt machine.
 */
import type { SystemSpec } from "../machines/types";
import { V86_VERSION } from "../machines/v86";
import type { StoredImage } from "./image-store";
import {
  opfsDir,
  readFile,
  readJson,
  removeQuietly,
  safeId,
  writeFile,
  writeJson,
  type DirectoryLike,
} from "./opfs";

export type SavedState = { systemId: string; fingerprint: string; size: number; savedAt: string };

/** Identity of everything a state depends on. Pure, so it is unit-tested. */
export function stateFingerprint(
  spec: SystemSpec,
  image?: Pick<StoredImage, "name" | "size" | "savedAt">,
): string {
  if (spec.engine.kind !== "v86") throw new Error(`${spec.id} cannot save its state`);
  const { memoryMb, vgaMemoryMb, drive } = spec.engine;
  const disk = image
    ? `own:${image.name}:${image.size}:${image.savedAt}`
    : `hosted:${spec.engine.image?.url}:${spec.engine.image?.size}`;
  return [spec.id, `v86@${V86_VERSION}`, `mem:${memoryMb}/${vgaMemoryMb}`, drive, disk].join("|");
}

export class StateStore {
  #root: () => Promise<DirectoryLike>;

  constructor(root: () => Promise<DirectoryLike> = () => opfsDir("states")) {
    this.#root = root;
  }

  async save(systemId: string, fingerprint: string, state: ArrayBuffer): Promise<SavedState> {
    const dir = await this.#root();
    // Write the state first and the metadata last, so a half-written state is never trusted.
    await removeQuietly(dir, metaKey(systemId));
    await writeFile(dir, stateKey(systemId), state);
    const meta: SavedState = {
      systemId,
      fingerprint,
      size: state.byteLength,
      savedAt: new Date().toISOString(),
    };
    await writeJson(dir, metaKey(systemId), meta);
    return meta;
  }

  /** Metadata only (cheap): for the panel's "resumes where you left off" line. */
  async peek(systemId: string, fingerprint: string): Promise<SavedState | undefined> {
    const dir = await this.#root();
    const meta = await readJson(dir, metaKey(systemId));
    if (!isSavedState(meta)) return undefined;
    if (meta.fingerprint !== fingerprint) {
      await removeQuietly(dir, stateKey(systemId), metaKey(systemId));
      return undefined;
    }
    return meta;
  }

  async load(systemId: string, fingerprint: string): Promise<ArrayBuffer | undefined> {
    const meta = await this.peek(systemId, fingerprint);
    if (!meta) return undefined;
    const file = await readFile(await this.#root(), stateKey(systemId));
    if (!file || file.size !== meta.size) return undefined;
    return file.arrayBuffer();
  }

  async remove(systemId: string): Promise<void> {
    await removeQuietly(await this.#root(), stateKey(systemId), metaKey(systemId));
  }
}

const stateKey = (systemId: string) => `${safeId(systemId)}.state`;
const metaKey = (systemId: string) => `${safeId(systemId)}.json`;

function isSavedState(v: unknown): v is SavedState {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.systemId === "string" &&
    typeof o.fingerprint === "string" &&
    typeof o.size === "number" &&
    typeof o.savedAt === "string"
  );
}
