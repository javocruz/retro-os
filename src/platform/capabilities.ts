/**
 * What this browser can do (roadmap 8.3), checked once and shown in About. The launcher uses it to refuse
 * cleanly where nothing can run and to warn where things will be slow, instead of failing mid-boot.
 */

export type Capabilities = {
  /** WebAssembly at all: without it no emulator runs. */
  wasm: boolean;
  /** WASM SIMD instructions; some emulator builds are faster with them. */
  wasmSimd: boolean;
  /** Cross-origin isolation, which unlocks SharedArrayBuffer for threaded emulators. */
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  /** AudioWorklet, used for emulator sound. */
  audioWorklet: boolean;
  /** Pointer lock, so PC guests get the mouse. */
  pointerLock: boolean;
  /** Browser storage that actually accepts files (filled in asynchronously by the launcher). */
  storage: boolean | undefined;
};

export type Environment = {
  WebAssembly?: { validate(bytes: BufferSource): boolean };
  crossOriginIsolated?: boolean;
  SharedArrayBuffer?: unknown;
  AudioWorkletNode?: unknown;
  Element?: { prototype: object };
};

/** The smallest module using a SIMD instruction (`v128.const` + `drop`): validates only where SIMD exists. */
const SIMD_PROBE = new Uint8Array([
  // header, type section (one `() -> ()`), function section, code section: v128.const 0 (16 bytes), drop, end
  0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 10, 23, 1, 21, 0, 253, 12, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 26, 11,
]);

export function detectCapabilities(env: Environment = globalThis as Environment): Capabilities {
  const wasm = typeof env.WebAssembly?.validate === "function";
  let wasmSimd = false;
  if (wasm) {
    try {
      wasmSimd = env.WebAssembly!.validate(SIMD_PROBE);
    } catch {
      wasmSimd = false;
    }
  }
  return {
    wasm,
    wasmSimd,
    crossOriginIsolated: env.crossOriginIsolated === true,
    sharedArrayBuffer: typeof env.SharedArrayBuffer === "function",
    audioWorklet: typeof env.AudioWorkletNode === "function",
    pointerLock: !!env.Element && "requestPointerLock" in env.Element.prototype,
    storage: undefined,
  };
}

export type Verdict = { level: "ok" } | { level: "slow" | "blocked"; message: string };

/** One sentence for the visitor, or nothing when all is well. */
export function verdict(c: Capabilities): Verdict {
  if (!c.wasm) {
    return {
      level: "blocked",
      message: "This browser can't run WebAssembly, so none of these machines can start.",
    };
  }
  if (!c.crossOriginIsolated || !c.sharedArrayBuffer) {
    return {
      level: "slow",
      message: "This page isn't cross-origin isolated here, so the emulators will run in a slower mode.",
    };
  }
  return { level: "ok" };
}

/** Rows for the About dialog. */
export function capabilityRows(c: Capabilities): { label: string; ok: boolean | undefined }[] {
  return [
    { label: "WebAssembly", ok: c.wasm },
    { label: "WebAssembly SIMD", ok: c.wasmSimd },
    { label: "Cross-origin isolation", ok: c.crossOriginIsolated },
    { label: "SharedArrayBuffer", ok: c.sharedArrayBuffer },
    { label: "Audio (AudioWorklet)", ok: c.audioWorklet },
    { label: "Mouse capture (pointer lock)", ok: c.pointerLock },
    { label: "Keeps disks and saved machines", ok: c.storage },
  ];
}
