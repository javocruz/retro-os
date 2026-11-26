/** Deciding whether something fits in the browser's storage quota, and what to clear when it doesn't. */

/** The shape of `navigator.storage.estimate()`; either field can be missing in some browsers. */
export type StorageEstimate = { usage?: number; quota?: number };

const MB = 1024 * 1024;

/**
 * Spare room we leave untouched. `estimate()` is approximate (browsers round and pad it on purpose), and
 * other tabs, caches and the emulator itself also write while we do. Max(50 MB, 10% of quota) keeps small
 * quotas safe, scaled for large ones, capped so a huge quota doesn't reserve gigabytes.
 */
export function safetyMargin(quota: number): number {
  return Math.min(Math.max(50 * MB, quota * 0.1), 1024 * MB);
}

/** Bytes free per the estimate, or undefined when the browser can't say. */
export function freeBytes(estimate: StorageEstimate | undefined): number | undefined {
  const { usage, quota } = estimate ?? {};
  if (typeof usage !== "number" || typeof quota !== "number" || !Number.isFinite(usage + quota)) {
    return undefined;
  }
  return Math.max(0, quota - usage);
}

/** How many bytes short we are of storing `bytes` plus the safety margin; 0 when it fits or is unknowable. */
export function shortfall(estimate: StorageEstimate | undefined, bytes: number): number {
  const free = freeBytes(estimate);
  if (free === undefined || !estimate?.quota) return 0; // unknown: try anyway, the write's own error is caught
  return Math.max(0, bytes + safetyMargin(estimate.quota) - free);
}

/** Extra bytes a save of `newBytes` needs when it replaces `replacedBytes` already stored under the same name. */
export const netBytes = (newBytes: number, replacedBytes = 0) => Math.max(0, newBytes - replacedBytes);

export const fitsInQuota = (estimate: StorageEstimate | undefined, bytes: number) =>
  shortfall(estimate, bytes) === 0;

export async function getEstimate(): Promise<StorageEstimate | undefined> {
  try {
    return await navigator.storage?.estimate?.();
  } catch {
    return undefined;
  }
}

export type EvictionCandidate = { systemId: string; size: number; lastUsedAt: string };

/**
 * Which saved states to delete to free `needed` bytes: least recently used first, never `keepId` (the system
 * being saved). `enough` is false when even deleting every candidate wouldn't be enough. Disk images are the
 * visitor's own files and are never candidates.
 */
export function chooseEvictions(
  candidates: readonly EvictionCandidate[],
  keepId: string,
  needed: number,
): { evict: string[]; enough: boolean } {
  const time = (c: EvictionCandidate) => {
    const t = Date.parse(c.lastUsedAt);
    return Number.isNaN(t) ? 0 : t; // an unreadable date counts as long ago
  };
  const ordered = candidates.filter((c) => c.systemId !== keepId).sort((a, b) => time(a) - time(b));
  const evict: string[] = [];
  let freed = 0;
  for (const c of ordered) {
    if (freed >= needed) break;
    evict.push(c.systemId);
    freed += c.size;
  }
  return { evict, enough: freed >= needed };
}

/** "820 KB", "12 MB", "1.4 GB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * MB) return `${(bytes / (1024 * MB)).toFixed(1)} GB`;
  if (bytes >= MB) return `${Math.round(bytes / MB)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
