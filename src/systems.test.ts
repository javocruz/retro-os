import { afterEach, describe, expect, it, vi } from "vitest";
import { ROSTER, publicRoster, rail } from "./systems";

describe("publicRoster", () => {
  it("removes every PC when the flag is off", () => {
    const shown = publicRoster(ROSTER, { pcs: false });
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.some((s) => rail(s) === "pc")).toBe(false);
    expect(shown.some((s) => s.engine.kind === "v86")).toBe(false);
    expect(shown.some((s) => s.distribution === "hosted-free" || s.distribution === "bring-your-own")).toBe(
      false,
    );
    expect(shown.map((s) => s.id)).toContain("system-1");
  });

  it("keeps the whole roster when the flag is on", () => {
    expect(publicRoster(ROSTER, { pcs: true })).toEqual([...ROSTER]);
  });
});

describe("SYSTEMS in a public build", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("has no PCs when no build flag turns them on", async () => {
    vi.stubEnv("MODE", "production");
    vi.stubEnv("VITE_TEST_HOOKS", "");
    vi.stubEnv("VITE_PCS", "");
    vi.resetModules();
    const fresh = await import("./systems");
    expect(fresh.PCS_ENABLED).toBe(false);
    expect(fresh.SYSTEMS.length).toBeGreaterThan(0);
    expect(fresh.SYSTEMS.some((s) => fresh.rail(s) === "pc")).toBe(false);
    expect(fresh.SYSTEMS_BY_ID.has("freedos")).toBe(false);
  });

  it("brings PCs back with VITE_PCS=1", async () => {
    vi.stubEnv("MODE", "production");
    vi.stubEnv("VITE_TEST_HOOKS", "");
    vi.stubEnv("VITE_PCS", "1");
    vi.resetModules();
    const fresh = await import("./systems");
    expect(fresh.SYSTEMS.some((s) => fresh.rail(s) === "pc")).toBe(true);
  });
});
