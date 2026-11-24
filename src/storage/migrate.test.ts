import { describe, expect, it } from "vitest";
import { migrateImageMeta } from "./image-store";
import { migrateMeta } from "./migrate";
import { migrateStateMeta } from "./state-store";

const v0Image = { systemId: "windows-98", name: "w98.img", size: 4096, savedAt: "2026-11-01T10:00:00.000Z" };
const v0State = { systemId: "freedos", fingerprint: "fp", size: 8, savedAt: "2026-11-02T10:00:00.000Z" };

describe("migrateImageMeta", () => {
  it("upgrades v0 (no version) to the current version with lastUsedAt = savedAt and a hard disk", () => {
    expect(migrateImageMeta(v0Image)).toEqual({
      kind: "ok",
      migrated: true,
      meta: { ...v0Image, v: 2, lastUsedAt: v0Image.savedAt, media: "hdd" },
    });
  });

  it("upgrades v1 to v2 by marking the image as a hard disk", () => {
    const v1 = { ...v0Image, v: 1, lastUsedAt: "2026-11-05T00:00:00.000Z" };
    expect(migrateImageMeta(v1)).toEqual({ kind: "ok", migrated: true, meta: { ...v1, v: 2, media: "hdd" } });
  });

  it("rejects a v2 file with an unknown media", () => {
    const bad = { ...v0Image, v: 2, lastUsedAt: v0Image.savedAt, media: "tape" };
    expect(migrateImageMeta(bad)).toEqual({ kind: "invalid" });
  });

  it("leaves current metadata as it is", () => {
    const current = { ...v0Image, v: 2, lastUsedAt: "2026-11-05T00:00:00.000Z", media: "cdrom" };
    expect(migrateImageMeta(current)).toEqual({ kind: "ok", migrated: false, meta: current });
  });

  it("reports a version from the future instead of reading it", () => {
    expect(migrateImageMeta({ ...v0Image, v: 3, extra: true })).toEqual({ kind: "newer" });
  });

  it("calls garbage invalid", () => {
    for (const bad of [undefined, null, "x", 3, [], {}, { ...v0Image, size: "big" }, { ...v0Image, v: -1 }]) {
      expect(migrateImageMeta(bad).kind).toBe("invalid");
    }
    expect(migrateImageMeta({ ...v0Image, v: "1" }).kind).toBe("invalid");
  });
});

describe("migrateStateMeta", () => {
  it("upgrades v0 to v1", () => {
    expect(migrateStateMeta(v0State)).toEqual({
      kind: "ok",
      migrated: true,
      meta: { ...v0State, v: 1, lastUsedAt: v0State.savedAt },
    });
  });

  it("leaves a newer version alone and rejects garbage", () => {
    expect(migrateStateMeta({ ...v0State, v: 9 })).toEqual({ kind: "newer" });
    expect(migrateStateMeta({ fingerprint: 1 }).kind).toBe("invalid");
  });
});

describe("migrateMeta chain", () => {
  it("runs every step from the stored version up to the current one", () => {
    const steps = [
      (m: Record<string, unknown>) => ({ ...m, a: 1 }),
      (m: Record<string, unknown>) => ({ ...m, b: 2 }),
    ];
    const guard = (o: Record<string, unknown>): o is Record<string, unknown> & { a?: number; b: number } =>
      o.b === 2;
    expect(migrateMeta({ v: 1 }, steps, guard)).toEqual({ kind: "ok", migrated: true, meta: { v: 2, b: 2 } });
    expect(migrateMeta({}, steps, guard)).toMatchObject({ kind: "ok", meta: { v: 2, a: 1, b: 2 } });
  });
});
