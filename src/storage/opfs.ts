/** Small helpers over the Origin Private File System, shared by the image and state stores. */

/** The subset of the OPFS directory API we use; lets tests pass an in-memory fake. */
export type DirectoryLike = Pick<FileSystemDirectoryHandle, "getFileHandle" | "removeEntry">;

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

/** A named folder in OPFS, created on first use. */
export async function opfsDir(name: string): Promise<DirectoryLike> {
  // Ask the browser not to evict our files under storage pressure; it may say no, which is fine.
  void navigator.storage.persist?.();
  const root = await navigator.storage.getDirectory();
  return root.getDirectoryHandle(name, { create: true });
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
