/** Small helpers over the Origin Private File System, shared by the image and state stores. */

import type { MigrateResult } from "./migrate";

/** The subset of the OPFS directory API we use; lets tests pass an in-memory fake. */
export type DirectoryLike = Pick<FileSystemDirectoryHandle, "getFileHandle" | "removeEntry" | "keys">;

/** Whether this browser can keep files between visits (OPFS with writable streams). */
export function canPersist(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "storage" in navigator &&
    typeof navigator.storage.getDirectory === "function" &&
    typeof FileSystemFileHandle !== "undefined" &&
    "createWritable" in FileSystemFileHandle.prototype
  );
}

/**
 * Whether OPFS actually works here, by trying it. The API can exist and still refuse every file, e.g. in
 * private browsing or WebKit's ephemeral sessions ("UnknownError ... transient reason").
 */
export async function opfsUsable(): Promise<boolean> {
  if (!canPersist()) return false;
  try {
    const root = await navigator.storage.getDirectory();
    const probe = await root.getFileHandle(".probe", { create: true });
    const writable = await probe.createWritable();
    await writable.write("ok");
    await writable.close();
    await root.removeEntry(".probe");
    return true;
  } catch {
    return false;
  }
}

/**
 * Run `fn` while holding a lock named after one system's stored files, so two tabs can't interleave a save,
 * a delete and a timestamp update of the same system. Where the Web Locks API is missing (older browsers,
 * the node test environment) it just runs `fn`.
 */
export function withStorageLock<T>(systemId: string, fn: () => Promise<T>): Promise<T> {
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  if (!locks) return fn();
  return locks.request(`retroos:storage:${systemId}`, fn);
}

/** A named folder in OPFS, created on first use. */
export async function opfsDir(name: string): Promise<DirectoryLike> {
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(name, { create: true });
}

/**
 * Ask the browser not to evict our files under storage pressure. Only worth asking when a visitor keeps
 * something big (a disk image): some browsers show a prompt, and it may say no, which is fine.
 */
export function requestPersistence(): void {
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** System ids become file names, so only allow characters that can't escape the folder. */
export function safeId(systemId: string): string {
  if (!/^[a-z0-9.-]+$/.test(systemId)) throw new Error(`Unsafe system id: ${systemId}`);
  return systemId;
}

export async function writeFile(dir: DirectoryLike, name: string, data: Blob | ArrayBuffer | string) {
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try {
    await writable.write(data);
  } finally {
    await writable.close();
  }
}

export async function readFile(dir: DirectoryLike, name: string): Promise<File | undefined> {
  try {
    return await (await dir.getFileHandle(name)).getFile();
  } catch {
    return undefined;
  }
}

export async function writeJson(dir: DirectoryLike, name: string, value: unknown) {
  await writeFile(dir, name, JSON.stringify(value));
}

export async function readJson(dir: DirectoryLike, name: string): Promise<unknown> {
  const file = await readFile(dir, name);
  if (!file) return undefined;
  try {
    return JSON.parse(await file.text());
  } catch {
    return undefined;
  }
}

export async function removeQuietly(dir: DirectoryLike, ...names: string[]) {
  for (const name of names) await dir.removeEntry(name).catch(() => undefined);
}

/** Names of the files in a folder. */
export async function listNames(dir: DirectoryLike): Promise<string[]> {
  const names: string[] = [];
  for await (const name of dir.keys()) names.push(name);
  return names;
}

/** Size in bytes of a file, or undefined when it doesn't exist. */
export async function fileSize(dir: DirectoryLike, name: string): Promise<number | undefined> {
  return (await readFile(dir, name))?.size;
}

/** A file written by a newer version of the app: we must neither read nor replace it. */
export class NewerFormatError extends Error {
  constructor(name: string) {
    super(`${name} was saved by a newer version of this app`);
    this.name = "NewerFormatError";
  }
}

/**
 * Read versioned metadata. Undefined when there is no (parseable) file. An older file is upgraded and written
 * back, best effort; a newer one is returned as "newer" and left untouched.
 */
export async function readMeta<T>(
  dir: DirectoryLike,
  name: string,
  migrate: (raw: unknown) => MigrateResult<T>,
): Promise<MigrateResult<T> | undefined> {
  const raw = await readJson(dir, name);
  if (raw === undefined) return undefined;
  const result = migrate(raw);
  if (result.kind === "ok" && result.migrated) await writeJson(dir, name, result.meta).catch(() => undefined);
  return result;
}

/** Throw before overwriting metadata that a newer version of the app wrote. */
export async function assertNotNewer(
  dir: DirectoryLike,
  name: string,
  migrate: (raw: unknown) => MigrateResult<unknown>,
) {
  const raw = await readJson(dir, name);
  if (raw !== undefined && migrate(raw).kind === "newer") throw new NewerFormatError(name);
}

/** One saved thing as the Storage panel sees it: the data file plus its metadata, either of which may be missing. */
export type StoredItem<M> = {
  systemId: string;
  /** Bytes in the data file (0 when it is missing). */
  size: number;
  /** When the data file or metadata was last written (ms since the epoch); 0 when unknown. */
  modifiedAt: number;
  /** Absent for orphaned data, garbage metadata, or metadata from a newer version. */
  meta?: M;
  newer: boolean;
};

/** Everything in a folder, grouped by system, including orphaned files. Sorted by system id. */
export async function listItems<M>(
  dir: DirectoryLike,
  dataExt: string,
  migrate: (raw: unknown) => MigrateResult<M>,
): Promise<StoredItem<M>[]> {
  const ids = new Set<string>();
  for (const name of await listNames(dir)) {
    const match = /^([a-z0-9.-]+)\.(?:json|state|img)$/.exec(name);
    if (match?.[1] && (name.endsWith(`.${dataExt}`) || name.endsWith(".json"))) ids.add(match[1]);
  }
  const items: StoredItem<M>[] = [];
  for (const systemId of [...ids].sort()) {
    const data = await readFile(dir, `${systemId}.${dataExt}`);
    const size = data?.size ?? 0;
    const metaFile = await readFile(dir, `${systemId}.json`);
    const modifiedAt = Math.max(data?.lastModified ?? 0, metaFile?.lastModified ?? 0);
    const result = await readMeta(dir, `${systemId}.json`, migrate);
    items.push({
      systemId,
      size,
      modifiedAt,
      meta: result?.kind === "ok" ? result.meta : undefined,
      newer: result?.kind === "newer",
    });
  }
  return items;
}
