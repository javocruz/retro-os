import { describe, expect, it } from "vitest";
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
