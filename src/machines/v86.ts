import type { V86, V86Image, V86Options } from "v86";
import type { BootOptions, Machine, MachineCapabilities, SystemSpec, V86Engine } from "./types";

/**
 * x86 PCs (DOS, Windows 1-98, free systems) through v86 (https://github.com/copy/v86, BSD-2-Clause).
 * The emulator's JS and WASM are loaded only when a PC is chosen (dynamic import: code splitting).
 * BIOS files are SeaBIOS/VGABIOS (LGPL), vendored in public/emulators/v86/ with their licence.
 */
/** v86 states only restore into the same emulator version; part of every saved state's fingerprint. */
export const V86_VERSION = "0.5.476";

const BIOS_URL = "/emulators/v86/seabios.bin";
const VGA_BIOS_URL = "/emulators/v86/vgabios.bin";

/** Build the v86 options for a system. Pure, so it can be unit-tested without a browser. */
export function v86Options(
  engine: V86Engine,
  disk: V86Image | undefined,
  extra: Pick<V86Options, "wasm_path" | "screen_container" | "initial_state">,
): V86Options {
  const options: V86Options = {
    ...extra,
    memory_size: engine.memoryMb * 1024 * 1024,
    vga_memory_size: engine.vgaMemoryMb * 1024 * 1024,
    bios: { url: BIOS_URL },
    vga_bios: { url: VGA_BIOS_URL },
    acpi: engine.acpi,
    autostart: true,
    // Keyboard and mouse stay off until the visitor clicks into the machine (setInputCaptured).
    disable_keyboard: false,
    disable_mouse: false,
  };
  if (disk) options[engine.drive] = disk;
  return options;
}

/** Which disk to boot: the visitor's own file, or the hosted free image. */
export function chooseDisk(engine: V86Engine, userImage: File | undefined): V86Image | undefined {
  if (userImage) {
    // v86 accepts a File here (it reads it in slices for large images), but its .d.ts only lists
    // ArrayBuffer; the cast is the documented escape hatch in v86.d.ts.
    return { buffer: userImage as unknown as ArrayBuffer };
  }
  if (engine.image) return { url: engine.image.url, async: false };
  return undefined;
}

export class V86Machine implements Machine {
  readonly capabilities: MachineCapabilities = { saveState: true, volume: false, absoluteMouse: false };
  #emulator: V86 | undefined;
  #screen: HTMLElement | undefined;
  #spec: SystemSpec;
  #engine: V86Engine;
  #onScreenClick = () => {
    // lock_mouse is async (its .d.ts says void) and rejects when the browser refuses pointer lock, e.g.
    // without a user gesture or in a headless browser. The guest still runs; it just won't get the mouse.
    Promise.resolve(this.#emulator?.lock_mouse() as unknown).catch((err: unknown) =>
      console.info("Pointer lock refused", err),
    );
  };

  constructor(spec: SystemSpec) {
    if (spec.engine.kind !== "v86") throw new Error(`${spec.id} is not a v86 system`);
    this.#spec = spec;
    this.#engine = spec.engine;
  }

  async boot({ container, onProgress, state, userImage, signal }: BootOptions): Promise<void> {
    const disk = chooseDisk(this.#engine, userImage);
    if (!disk) throw new Error(`${this.#spec.name} needs a disk image from your computer.`);

    onProgress(0.05, "Loading the PC emulator");
    const [{ V86: V86Ctor }, { default: wasmUrl }] = await Promise.all([
      import("v86"),
      import("v86/build/v86.wasm?url"),
    ]);
    signal?.throwIfAborted();

    const screen = document.createElement("div");
    screen.className = "v86-screen";
    // v86 expects exactly this structure: a text-mode layer, then a canvas for graphics modes.
    const text = document.createElement("div");
    text.className = "v86-text";
    const canvas = document.createElement("canvas");
    canvas.style.display = "none";
    screen.append(text, canvas);
    screen.addEventListener("click", this.#onScreenClick);
    container.replaceChildren(screen);
    this.#screen = screen;

    const emulator = new V86Ctor(
      v86Options(this.#engine, disk, {
        wasm_path: wasmUrl,
        screen_container: screen,
        initial_state: state ? { buffer: state } : undefined,
      }),
    );
    this.#emulator = emulator;
    emulator.keyboard_set_enabled(false);

    await new Promise<void>((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new DOMException("Boot cancelled", "AbortError")));
      emulator.add_listener("download-progress", (p) => {
        if (!p.lengthComputable || p.total === 0) return;
        const fileShare = 1 / p.file_count;
        const overall = (p.file_index + p.loaded / p.total) * fileShare;
        onProgress(0.1 + overall * 0.8, `Loading ${p.file_name}`);
      });
      emulator.add_listener("download-error", (e) => reject(new Error(`Could not load ${e.file_name}`)));
      emulator.add_listener("emulator-started", () => {
        onProgress(1, "Running");
        resolve();
      });
    });
  }

  pause() {
    void this.#emulator?.stop();
  }

  resume() {
    void this.#emulator?.run();
  }

  saveState(): Promise<ArrayBuffer> {
    if (!this.#emulator) return Promise.reject(new Error("Machine is not running"));
    return this.#emulator.save_state();
  }

  setInputCaptured(on: boolean) {
    this.#emulator?.keyboard_set_enabled(on);
    this.#emulator?.mouse_set_enabled(on);
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }

  setVolume() {
    // v86 only exposes volume through its internal bus; capabilities.volume is false.
  }

  async destroy() {
    this.#screen?.removeEventListener("click", this.#onScreenClick);
    const emulator = this.#emulator;
    this.#emulator = undefined;
    if (emulator) await emulator.destroy();
    this.#screen?.remove();
    this.#screen = undefined;
  }
}
