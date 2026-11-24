import type { BootOptions, InfiniteMacEngine, Machine, MachineCapabilities, SystemSpec } from "./types";

/**
 * Real classic Mac OS and NeXTSTEP through Infinite Mac's public embed (https://infinitemac.org/embed-docs).
 * Infinite Mac hosts the emulators, ROMs and disk images; we only frame them and talk over postMessage.
 * Message shapes mirror its `src/embed-types.ts`.
 */
export const INFINITE_MAC_ORIGIN = "https://infinitemac.org";

type ControlEvent =
  | { type: "emulator_pause" }
  | { type: "emulator_unpause" }
  | { type: "emulator_key_down" | "emulator_key_up"; code: string };

type NotificationEvent =
  { type: "emulator_loaded" } | { type: "emulator_exited" } | { type: "emulator_error"; error: string };

/** How long to wait for `emulator_loaded` before giving up. Heavy PowerPC systems need minutes. */
const LOAD_TIMEOUT_MS = 5 * 60_000;

export function buildEmbedUrl(engine: InfiniteMacEngine, scale = 1, origin = INFINITE_MAC_ORIGIN): string {
  const url = new URL("/embed", origin);
  url.searchParams.set("disk", engine.disk);
  if (engine.machine) url.searchParams.set("machine", engine.machine);
  url.searchParams.set("infinite_hd", String(engine.infiniteHd));
  // Their saved HD persists files in *their* origin's storage; keep each visit clean and predictable.
  url.searchParams.set("saved_hd", "false");
  // No `screenSize`: in embed mode the guest screen is the iframe's size divided by screen_scale.
  // Passing screenSize switches the embed out of that mode and it draws its own bezel and drawers.
  if (scale !== 1) url.searchParams.set("screen_scale", String(scale));
  return url.toString();
}

/** Largest whole-number scale that fits the guest screen in the available box (crisp pixels). */
export function integerScale(
  screen: { width: number; height: number },
  box: { width: number; height: number },
) {
  return Math.max(1, Math.floor(Math.min(box.width / screen.width, box.height / screen.height)));
}

export function parseNotification(data: unknown): NotificationEvent | undefined {
  if (typeof data !== "object" || data === null || !("type" in data)) return undefined;
  const { type } = data as { type: unknown };
  if (type === "emulator_loaded" || type === "emulator_exited") return { type };
  if (type === "emulator_error") {
    const error = (data as { error?: unknown }).error;
    return { type, error: typeof error === "string" ? error : "Unknown emulator error" };
  }
  return undefined;
}

export class InfiniteMacMachine implements Machine {
  readonly capabilities: MachineCapabilities = { saveState: false, volume: false, absoluteMouse: true };
  #iframe: HTMLIFrameElement | undefined;
  #onMessage: ((e: MessageEvent) => void) | undefined;
  #engine: InfiniteMacEngine;
  #spec: SystemSpec;

  constructor(spec: SystemSpec) {
    if (spec.engine.kind !== "infinite-mac") throw new Error(`${spec.id} is not an Infinite Mac system`);
    this.#spec = spec;
    this.#engine = spec.engine;
  }

  boot({ container, viewport, onProgress, onPhase, onStop, signal }: BootOptions): Promise<void> {
    const { width, height } = this.#engine.screen;
    const scale = integerScale(this.#engine.screen, viewport ?? { width, height });
    const iframe = document.createElement("iframe");
    iframe.src = buildEmbedUrl(this.#engine, scale);
    iframe.width = String(width * scale);
    iframe.height = String(height * scale);
    iframe.title = `${this.#spec.name}, running in an emulator`;
    // Lets the framed emulator use SharedArrayBuffer for full speed.
    iframe.allow = "cross-origin-isolated; autoplay; fullscreen";
    // Least privilege for the framed site: it runs its own scripts in its own origin, may lock the pointer,
    // download files a visitor exports and open links in new tabs, but can't navigate our page or submit forms.
    iframe.sandbox.add(
      "allow-scripts",
      "allow-same-origin",
      "allow-pointer-lock",
      "allow-downloads",
      "allow-popups",
    );
    iframe.className = "machine-frame";
    this.#iframe = iframe;
    onProgress(0.1, "Contacting Infinite Mac");

    return new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(new Error("The emulator did not finish loading in time.")),
        LOAD_TIMEOUT_MS,
      );
      let loaded = false;
      const done = () => window.clearTimeout(timer);
      signal?.addEventListener(
        "abort",
        () => {
          done();
          reject(new DOMException("Boot cancelled", "AbortError"));
        },
        { once: true },
      );
      this.#onMessage = (e: MessageEvent) => {
        if (e.origin !== INFINITE_MAC_ORIGIN || e.source !== iframe.contentWindow) return;
        const msg = parseNotification(e.data);
        if (!msg) return;
        if (msg.type === "emulator_loaded") {
          loaded = true;
          done();
          onPhase?.("running");
          onProgress(1, "Running");
          resolve();
        } else if (msg.type === "emulator_error") {
          done();
          if (loaded) onStop?.({ kind: "error", message: msg.error });
          else reject(new Error(msg.error));
        } else if (msg.type === "emulator_exited" && loaded) {
          // The guest shut itself down (e.g. Special → Shut Down).
          onStop?.({ kind: "exited" });
        }
      };
      window.addEventListener("message", this.#onMessage);
      iframe.addEventListener(
        "load",
        () => {
          onPhase?.("code-loaded");
          onProgress(0.4, "Loading emulator and disks");
        },
        { once: true },
      );
      container.replaceChildren(iframe);
    });
  }

  pause() {
    this.#send({ type: "emulator_pause" });
  }

  resume() {
    this.#send({ type: "emulator_unpause" });
  }

  setInputCaptured(on: boolean) {
    if (on) this.#iframe?.focus();
    else this.#iframe?.blur();
  }

  setVolume() {
    // The embed API has no volume control; the launcher hides the slider (capabilities.volume).
  }

  async destroy() {
    if (this.#onMessage) window.removeEventListener("message", this.#onMessage);
    this.#onMessage = undefined;
    if (this.#iframe) {
      // Navigating away first makes the browser tear the emulator's workers down promptly.
      this.#iframe.src = "about:blank";
      this.#iframe.remove();
    }
    this.#iframe = undefined;
  }

  #send(event: ControlEvent) {
    this.#iframe?.contentWindow?.postMessage(event, INFINITE_MAC_ORIGIN);
  }
}
