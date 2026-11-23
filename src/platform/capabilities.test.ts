import { describe, expect, it } from "vitest";
import { capabilityRows, detectCapabilities, verdict, type Environment } from "./capabilities";

const full: Environment = {
  WebAssembly,
  crossOriginIsolated: true,
  SharedArrayBuffer: function SharedArrayBuffer() {},
  AudioWorkletNode: function AudioWorkletNode() {},
  Element: { prototype: { requestPointerLock() {} } },
};

describe("detectCapabilities", () => {
  it("sees everything in a capable environment", () => {
    const c = detectCapabilities(full);
    expect(c).toMatchObject({
      wasm: true,
      crossOriginIsolated: true,
      sharedArrayBuffer: true,
      audioWorklet: true,
      pointerLock: true,
      storage: undefined,
    });
  });

  it("detects SIMD with a real validator (Node's V8 supports it)", () => {
    expect(detectCapabilities(full).wasmSimd).toBe(true);
    expect(detectCapabilities({ ...full, WebAssembly: { validate: () => false } }).wasmSimd).toBe(false);
  });

  it("reports what's missing", () => {
    const c = detectCapabilities({});
    expect(c).toMatchObject({ wasm: false, wasmSimd: false, crossOriginIsolated: false, pointerLock: false });
  });
});

describe("verdict", () => {
  it("is ok when everything is there", () => {
    expect(verdict(detectCapabilities(full)).level).toBe("ok");
  });

  it("blocks without WebAssembly and warns without isolation", () => {
    expect(verdict(detectCapabilities({})).level).toBe("blocked");
    expect(verdict(detectCapabilities({ ...full, crossOriginIsolated: false })).level).toBe("slow");
  });
});

describe("capabilityRows", () => {
  it("lists every capability, with storage unknown until probed", () => {
    const rows = capabilityRows(detectCapabilities(full));
    expect(rows).toHaveLength(7);
    expect(rows.at(-1)).toEqual({ label: "Keeps disks and saved machines", ok: undefined });
  });
});
