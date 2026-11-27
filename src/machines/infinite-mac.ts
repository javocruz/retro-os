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

/** After this long without `emulator_loaded` the boot screen says Infinite Mac is slow; booting continues. */
export const SOFT_TIMEOUT_MS = 20_000;
/** How long to wait for `emulator_loaded` before giving up. Heavy PowerPC systems need minutes. */
export const HARD_TIMEOUT_MS = 5 * 60_000;

/** How long one reachability probe may take before it counts as failed. */
export const PROBE_TIMEOUT_MS = 10_000;

export const OFFLINE_MESSAGE = "You're offline. Macs and NeXT run on infinitemac.org and need a connection.";
export const UNREACHABLE_MESSAGE =
  "Infinite Mac can't be reached right now. It may be down; try again later.";
export const SLOW_LABEL = "Still loading: Infinite Mac is busy…";
const HARD_TIMEOUT_MESSAGE =
  "Infinite Mac did not finish loading in 5 minutes. It may be busy or down; press Restart to try again.";

/** Everything the adapter takes from the outside world, so tests can fake time, the network and connectivity. */
export type InfiniteMacOptions = {
  softTimeoutMs?: number;
  hardTimeoutMs?: number;
  /** A probe that hasn't answered by then counts as unreachable (a blackholed host never refuses). */
  probeTimeoutMs?: number;
  isOnline?: () => boolean;
  /** Resolves when Infinite Mac answers at all (any status); rejects when the network can't reach it. */
  probe?: (origin: string, signal: AbortSignal) => Promise<unknown>;
};

/**
 * `no-cors` makes the response opaque (we can't read it) but a network failure, DNS error or refused connection
 * still rejects, which is all we need to tell "unreachable" from "slow". The probe asks for /embed because the
 * page's cross-origin isolation (COEP) only lets no-cors responses through when they carry
 * `Cross-Origin-Resource-Policy: cross-origin`, which the embed page sends and, say, /favicon.ico does not.
 * HEAD keeps it to headers.
 */
const defaultProbe: NonNullable<InfiniteMacOptions["probe"]> = (origin, signal) =>
  fetch(`${origin}/embed`, { method: "HEAD", mode: "no-cors", cache: "no-store", signal });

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
  // The embed pauses itself when scrolled or tabbed out of view and resumes on return (saves battery).
  url.searchParams.set("auto_pause", "true");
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
  #cleanup: (() => void) | undefined;
  #engine: InfiniteMacEngine;
  #spec: SystemSpec;
  #options: InfiniteMacOptions;

  constructor(spec: SystemSpec, options: InfiniteMacOptions = {}) {
    if (spec.engine.kind !== "infinite-mac") throw new Error(`${spec.id} is not an Infinite Mac system`);
    this.#spec = spec;
    this.#engine = spec.engine;
    this.#options = options;
  }

  boot({ container, viewport, onProgress, onPhase, onStop, signal }: BootOptions): Promise<void> {
    const {
      softTimeoutMs = SOFT_TIMEOUT_MS,
      hardTimeoutMs = HARD_TIMEOUT_MS,
      probeTimeoutMs = PROBE_TIMEOUT_MS,
      isOnline = () => navigator.onLine,
      probe = defaultProbe,
    } = this.#options;
    if (signal?.aborted) return Promise.reject(new DOMException("Boot cancelled", "AbortError"));
    // Fail before building anything: nothing here can work without a connection.
    if (!isOnline()) return Promise.reject(new Error(OFFLINE_MESSAGE));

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
    // The embed swallows Tab and the parent never sees keys typed inside it, so a keyboard user who tabbed in
    // could not get out. Skip it in the tab order; people click the screen to use it and click away to leave.
    iframe.tabIndex = -1;
    this.#iframe = iframe;
    onProgress(0.1, "Contacting Infinite Mac");

    return new Promise<void>((resolve, reject) => {
      let loaded = false;
      let slow = false;
      let over = false;
      let failed = false;
      let probing = false;
      const probeAbort = new AbortController();
      // Stop watching for boot problems; a running machine reports its own errors through onStop.
      const settle = () => {
        over = true;
        window.clearTimeout(hardTimer);
        window.clearTimeout(softTimer);
        window.removeEventListener("offline", onOffline);
        probeAbort.abort();
      };
      const detach = () => {
        if (this.#onMessage) window.removeEventListener("message", this.#onMessage);
        this.#onMessage = undefined;
      };
      // Once failed the boot is over: late messages from the frame must not move the UI on.
      const fail = (error: Error) => {
        failed = true;
        settle();
        detach();
        reject(error);
      };
      // One reachability check; false when it rejects or takes longer than the probe timeout.
      const runProbe = () =>
        new Promise<boolean>((resolve) => {
          const own = new AbortController();
          const timer = window.setTimeout(() => {
            own.abort();
            resolve(false);
          }, probeTimeoutMs);
          probeAbort.signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
          probe(INFINITE_MAC_ORIGIN, own.signal).then(
            () => {
              window.clearTimeout(timer);
              resolve(true);
            },
            () => {
              window.clearTimeout(timer);
              resolve(false);
            },
          );
        });
      // A slow boot is "busy" unless a fresh probe says the site is down. An early probe's verdict is stale by now
      // (a blip must not fail a heavy but healthy boot), so ask again; the hard timer decides otherwise.
      const judgeSlowBoot = async () => {
        if (loaded || failed || probing) return;
        onProgress(0.4, SLOW_LABEL);
        probing = true;
        const reachable = await runProbe();
        probing = false;
        if (!reachable && !loaded && !failed) fail(new Error(UNREACHABLE_MESSAGE));
      };
      const hardTimer = window.setTimeout(() => fail(new Error(HARD_TIMEOUT_MESSAGE)), hardTimeoutMs);
      const softTimer = window.setTimeout(() => {
        slow = true;
        void judgeSlowBoot();
      }, softTimeoutMs);
      const onOffline = () => {
        if (!loaded) fail(new Error(OFFLINE_MESSAGE));
      };
      window.addEventListener("offline", onOffline);
      this.#cleanup = () => {
        settle();
        detach();
      };
      // In parallel with the frame, so a slow probe never delays a working boot. Only a slow boot ever acts on it.
      void runProbe().then((reachable) => {
        if (!reachable && slow && !probeAbort.signal.aborted) void judgeSlowBoot();
      });
      signal?.addEventListener(
        "abort",
        () => {
          failed = true;
          settle();
          detach();
          reject(new DOMException("Boot cancelled", "AbortError"));
        },
        { once: true },
      );
      this.#onMessage = (e: MessageEvent) => {
        if (failed || e.origin !== INFINITE_MAC_ORIGIN || e.source !== iframe.contentWindow) return;
        const msg = parseNotification(e.data);
        if (!msg) return;
        if (msg.type === "emulator_loaded") {
          loaded = true;
          settle();
          onPhase?.("running");
          onProgress(1, "Running");
          resolve();
        } else if (msg.type === "emulator_error") {
          if (loaded) onStop?.({ kind: "error", message: msg.error });
          else fail(new Error(msg.error));
        } else if (msg.type === "emulator_exited" && loaded) {
          // The guest shut itself down (e.g. Special → Shut Down).
          onStop?.({ kind: "exited" });
        }
      };
      window.addEventListener("message", this.#onMessage);
      iframe.addEventListener(
        "load",
        () => {
          // A failure page loading into the frame must not put the boot screen back after an error.
          if (over) return;
          onPhase?.("code-loaded");
          if (!slow) onProgress(0.4, "Loading emulator and disks");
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
    this.#cleanup?.();
    this.#cleanup = undefined;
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
