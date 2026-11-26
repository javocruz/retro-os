/**
 * Versioned metadata. Every JSON file stored next to a disk or a saved state carries a schema version `v`, so
 * a later release can change its shape without losing a visitor's data. Files written before versions existed
 * have no `v` and count as version 0.
 */

/** One step upgrades metadata from version `i` to `i + 1` (its index in the chain). */
export type MigrationStep = (meta: Record<string, unknown>) => Record<string, unknown>;

export type MigrateResult<T> =
  /** `migrated`: the file was older, so the caller should write the upgraded copy back. */
  | { kind: "ok"; meta: T; migrated: boolean }
  /** Written by a newer deploy (e.g. in another tab). Leave the file alone; this build can't read it. */
  | { kind: "newer" }
  | { kind: "invalid" };

/**
 * Run the chain on `raw`. The current version is `steps.length`: adding a version means appending one step
 * and widening the type guard.
 */
export function migrateMeta<T>(
  raw: unknown,
  steps: readonly MigrationStep[],
  isCurrent: (value: Record<string, unknown>) => value is Record<string, unknown> & T,
): MigrateResult<T> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return { kind: "invalid" };
  let meta = { ...(raw as Record<string, unknown>) };
  const found = meta.v ?? 0;
  if (typeof found !== "number" || !Number.isInteger(found) || found < 0) return { kind: "invalid" };
  if (found > steps.length) return { kind: "newer" };
  for (let v = found; v < steps.length; v++) meta = { ...steps[v]!(meta), v: v + 1 };
  return isCurrent(meta) ? { kind: "ok", meta, migrated: found < steps.length } : { kind: "invalid" };
}

export const isString = (v: unknown): v is string => typeof v === "string";
export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
