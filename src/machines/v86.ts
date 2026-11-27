import type { BootOrder, Event as V86Event, V86, V86Image, V86Options } from "v86";
import { TextScreenWatcher, type BootPhase } from "../perf/boot-timeline";
import { instantiateFrom, v86Module } from "./v86-wasm";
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
  extra: Pick<V86Options, "wasm_fn" | "wasm_path" | "screen_container" | "initial_state">,
  media: "hdd" | "cdrom" = "hdd",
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
  if (disk && media === "cdrom") {
    options.cdrom = disk;
    // CD first. v86 only picks this order by itself when no disk is attached; naming it keeps a CD booting
    // whatever else gets attached later. (0x123 = CD, hard disk, floppy; the enum is type-only here, so the
    // number is spelled out to avoid importing v86's code before it is needed.)
    options.boot_order = 0x123 as BootOrder;
  } else if (disk) {
    options[engine.drive] = disk;
  }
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

/** v86's code (a separate chunk) and the URL of its WebAssembly, loaded once and shared by every boot. */
let code: Promise<{ V86: typeof V86; wasmUrl: string }> | undefined;
function loadV86Code() {
  // The public build has no PCs (src/systems.ts). Testing the build flags inline, rather than importing
  // PCS_ENABLED, lets the bundler see a constant and leave v86's JS and WebAssembly out of that build entirely.
  const pcsBuilt =
    import.meta.env.VITE_PCS === "1" ||
    import.meta.env.VITE_TEST_HOOKS === "1" ||
    import.meta.env.MODE === "test";
  code ??= (
    pcsBuilt
      ? Promise.all([import("v86"), import("v86/build/v86.wasm?url")])
      : Promise.reject(new Error("This build has no PC emulator (build with VITE_PCS=1)."))
  )
    .then(([lib, wasm]) => ({ V86: lib.V86, wasmUrl: wasm.default }))
    .catch((err: unknown) => {
      code = undefined;
      throw err;
    });
  return code;
}

/** Disk images already prefetched this visit; each is downloaded at most once. */
const prefetched = new Set<string>();

/**
 * Warm everything a PC needs before Power on (roadmap 9.4): the emulator code, its compiled WebAssembly and
 * the hosted disk. The disk body is read to the end, so the download completes and lands in the browser's
 * caches instead of being abandoned half-way. Best effort: failures are ignored here and surface at boot.
 */
export async function prefetchPc(engine: V86Engine): Promise<void> {
  try {
    const { wasmUrl } = await loadV86Code();
    const image = engine.image?.url;
    const disk =
      image && !prefetched.has(image)
        ? (prefetched.add(image),
          fetch(image, { priority: "low" } as RequestInit)
            .then((r) => r.arrayBuffer())
            .catch(() => prefetched.delete(image))) // let a later linger try again
        : undefined;
    await Promise.all([v86Module(wasmUrl), disk]);
  } catch {
    // Boot will retry and report.
  }
}

export class V86Machine implements Machine {
  readonly capabilities: MachineCapabilities = { saveState: true, volume: false, absoluteMouse: false };
  #emulator: V86 | undefined;
  #screen: HTMLElement | undefined;
  #spec: SystemSpec;
  #engine: V86Engine;
  #unlisten: (() => void)[] = [];
  /** Whether the visitor gave this machine the keyboard and mouse; starts released. */
  #inputCaptured = false;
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

  async boot({
    container,
    onProgress,
    onPhase,
    state,
    userImage,
    userImageMedia,
    signal,
  }: BootOptions): Promise<void> {
    const disk = chooseDisk(this.#engine, userImage);
    if (!disk) throw new Error(`${this.#spec.name} needs a disk image from your computer.`);

    onProgress(0.05, "Loading the PC emulator");
    const { V86: V86Ctor, wasmUrl } = await loadV86Code();
    // Compile (or reuse) the WebAssembly before v86 starts, so a failed download fails this boot visibly.
    const wasmModule = await v86Module(wasmUrl);
    signal?.throwIfAborted();
    onPhase?.("code-loaded");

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
      v86Options(
        this.#engine,
        disk,
        {
          // Instantiate from the module compiled once per visit, instead of v86 fetching the file every boot.
          // (v86 then doesn't keep its own copy of the bytes; only its zstd worker for chunked .zst disks
          // would need them, and TestOS uses no such disks.)
          wasm_fn: instantiateFrom(wasmModule),
          screen_container: screen,
          initial_state: state ? { buffer: state } : undefined,
        },
        userImage ? userImageMedia : undefined,
      ),
    );
    this.#emulator = emulator;

    // Every listener we add is removed on destroy, so v86's event bus never points back at a dead machine.
    const listen = <T extends keyof V86Event>(event: T, fn: (arg: V86Event[T]) => void) => {
      emulator.add_listener(event, fn);
      this.#unlisten.push(() => emulator.remove_listener(event, fn));
    };

    await new Promise<void>((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new DOMException("Boot cancelled", "AbortError")), {
        once: true,
      });
      listen("download-progress", (p) => {
        if (!p.lengthComputable || p.total === 0) return;
        const fileShare = 1 / p.file_count;
        const overall = (p.file_index + p.loaded / p.total) * fileShare;
        onProgress(0.1 + overall * 0.8, `Loading ${p.file_name}`);
      });
      listen("download-error", (e) => reject(new Error(`Could not load ${e.file_name}`)));
      if (onPhase) this.#unlisten.push(attachBootPhases(emulator, this.#engine, onPhase));
      // v86 sends emulator-started again on every resume after a pause; only the first one is the boot.
      let started = false;
      listen("emulator-started", () => {
        if (started) return;
        started = true;
        // v86 creates its keyboard and mouse handlers during its async start-up, after the constructor
        // returns, and they start enabled; a call before this point is lost. Apply the visitor's choice now.
        this.#applyInput();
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

  progressCounter(): number {
    return this.#emulator?.get_instruction_counter() ?? 0;
  }

  saveState(): Promise<ArrayBuffer> {
    if (!this.#emulator) return Promise.reject(new Error("Machine is not running"));
    return this.#emulator.save_state();
  }

  setInputCaptured(on: boolean) {
    this.#inputCaptured = on;
    this.#applyInput();
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }

  #applyInput() {
    this.#emulator?.keyboard_set_enabled(this.#inputCaptured);
    this.#emulator?.mouse_set_enabled(this.#inputCaptured);
  }

  setVolume() {
    // v86 only exposes volume through its internal bus; capabilities.volume is false.
  }

  async destroy() {
    this.#screen?.removeEventListener("click", this.#onScreenClick);
    const emulator = this.#emulator;
    this.#emulator = undefined;
    for (const unlisten of this.#unlisten.splice(0)) unlisten();
    if (emulator) {
      releaseAudio(emulator);
      await emulator.destroy();
    }
    this.#screen?.remove();
    this.#screen = undefined;
  }
}

/**
 * Work around a leak: Chrome keeps v86's AudioWorkletNode alive as a "pending activity" even after its
 * AudioContext is closed, and the node's port handler holds v86's event bus and through it the whole machine
 * (tens to hundreds of MB of guest RAM per switch). Dropping the handler and disconnecting the node breaks
 * that chain. These are v86 internals, so every step is optional. Reported upstream as
 * https://github.com/copy/v86/issues/1680; remove once v86's own destroy() does this.
 */
function releaseAudio(emulator: V86) {
  type Dac = { node_processor?: { port?: MessagePort; disconnect?: () => void } };
  const speaker = (emulator as unknown as { speaker_adapter?: { dac?: Dac } }).speaker_adapter;
  const node = speaker?.dac?.node_processor;
  if (!node) return;
  if (node.port) node.port.onmessage = null;
  try {
    node.disconnect?.();
  } catch {
    // Already disconnected.
  }
}

/** The part of v86's event API the phase reporter needs; lets tests pass a fake emulator. */
export type V86Events = Pick<V86, "add_listener" | "remove_listener">;

/**
 * Report boot phases from v86's events (roadmap 8.2). Each listener removes itself once its phase is reached
 * (screen-put-char fires for every character drawn); the returned function removes whatever is left.
 */
export function attachBootPhases(emulator: V86Events, engine: V86Engine, onPhase: (p: BootPhase) => void) {
  const live = new Set<() => void>();
  const on = <T extends keyof V86Event>(event: T, fn: (arg: V86Event[T]) => void) => {
    emulator.add_listener(event, fn);
    const off = () => {
      emulator.remove_listener(event, fn);
      live.delete(off);
    };
    live.add(off);
    return off;
  };

  // Downloads finished: the last BIOS/disk file's progress reaches its total. v86 reports its own WebAssembly
  // download (when it fetches it) as a separate list of one file, so that one is ignored.
  const offDownloads = on("download-progress", (p) => {
    if (/\.wasm(\?|$)/.test(p.file_name)) return;
    if (p.lengthComputable && p.loaded >= p.total && p.file_index === p.file_count - 1) {
      offDownloads();
      onPhase("assets-loaded");
    }
  });

  let running = false;
  let desktopSeen = false;
  const desktop = () => {
    desktopSeen = true;
    offText?.();
    offGraphics?.();
    // On resume the restored screen is drawn before the CPU runs; report it once running instead.
    if (running) onPhase("desktop");
  };
  const offStarted = on("emulator-started", () => {
    offStarted();
    running = true;
    onPhase("running");
    if (desktopSeen) onPhase("desktop");
  });

  let offText: (() => void) | undefined;
  let offGraphics: (() => void) | undefined;
  const when = engine.desktopWhen;
  if (when && "text" in when) {
    const watcher = new TextScreenWatcher(when.text);
    offText = on("screen-put-char", ([row, col, chr]) => {
      if (watcher.put(row, col, chr)) desktop();
    });
  } else if (when && "graphics" in when) {
    offGraphics = on("screen-set-size", ([, , bpp]) => {
      if (bpp > 0) desktop();
    });
  }

  return () => {
    for (const off of [...live]) off();
  };
}
