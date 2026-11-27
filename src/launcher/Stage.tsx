import { useEffect, useRef, useState } from "react";
import type { Machine, SystemSpec } from "../machines/types";
import { debugFlag } from "./debug";
import { MachineView } from "./MachineView";
import { TryList } from "./SystemPanel";

/** How long Esc must be held to release the keyboard and mouse (HANDBOOK 6.5). */
export const ESC_HOLD_MS = 800;
/** Give up saving after this long rather than trap the visitor in a machine. */
const SAVE_TIMEOUT_MS = 15_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Timed out")), ms);
    p.then(
      (v) => {
        window.clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        window.clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}

/**
 * A powered-on machine with its control bar: previous/next era, restart, full screen, release input,
 * power off. The bar sits above the screen (never on top of it) so it is always reachable.
 */
export function Stage({
  spec,
  userImage,
  userImageMedia,
  initialState,
  startedAt,
  notice,
  onSaveState,
  switching,
  inputBlocked = false,
  onPrev,
  onNext,
  onPowerOff,
  exitRequest = 0,
  onExit,
}: {
  spec: SystemSpec;
  userImage?: File;
  userImageMedia?: "hdd" | "cdrom";
  /** Resume from this state on the first boot; Restart always cold-boots. */
  initialState?: ArrayBuffer;
  /** When the visitor clicked Power on (performance.now()), for the boot timeline. */
  startedAt?: number;
  /** A message that replaces the usual hint for a moment, e.g. when saving failed. */
  notice?: string;
  /** Called with the machine's state before it is switched off, when it can save one. */
  onSaveState?(state: ArrayBuffer): Promise<void>;
  switching: boolean;
  /** A dialog is open: the guest must not hold the keyboard, or Esc and Tab never reach the dialog. */
  inputBlocked?: boolean;
  /** `clickedAt`: when the visitor clicked (performance.now()), so the next boot's timeline includes the save. */
  onPrev(clickedAt: number): void;
  onNext(clickedAt: number): void;
  onPowerOff(): void;
  /** Bumped by the launcher when the visitor picks another system: save, then call `onExit`. */
  exitRequest?: number;
  onExit?(): void;
}) {
  // Test hook for the error boundary (roadmap 8.4); simulates a crash, changes nothing else.
  if (debugFlag("crash-stage")) throw new Error("Simulated crash (debug=crash-stage)");
  const stageRef = useRef<HTMLDivElement>(null);
  const machineRef = useRef<Machine | undefined>(undefined);
  // Restarts belong to one visit to one system. The stage stays mounted across era switches (so full screen
  // survives), so the restart is forgotten whenever the running system changes, including on a return trip.
  // This is React's "adjust state when a prop changes" pattern: compare during render, not in an effect.
  const [restart, setRestart] = useState<{ id: string; count: number; at: number } | undefined>();
  const [runningId, setRunningId] = useState(spec.id);
  if (runningId !== spec.id) {
    setRunningId(spec.id);
    setRestart(undefined);
  }
  const restarted = restart?.id === spec.id ? restart : undefined;
  const bootNonce = restarted?.count ?? 0;
  const [saving, setSaving] = useState(false);
  // After a Restart the saved state is ignored: Restart means a real cold boot.
  const state = bootNonce === 0 ? initialState : undefined;

  /** Save the machine (if it can) before leaving it, then run `leave`. Never blocks leaving for long. */
  const leave = async (then: (clickedAt: number) => void) => {
    const clickedAt = performance.now();
    const machine = machineRef.current;
    if (saving) return;
    if (machine?.saveState && machine.capabilities.saveState && onSaveState) {
      setSaving(true);
      try {
        const snapshot = await withTimeout(machine.saveState(), SAVE_TIMEOUT_MS);
        await onSaveState(snapshot);
      } catch (err) {
        console.warn("Could not save the machine's state", err);
      } finally {
        setSaving(false);
      }
    }
    then(clickedAt);
  };
  // Only requests made after this stage mounted count; an older count must not switch a new machine off.
  const handledExit = useRef(exitRequest);
  useEffect(() => {
    if (exitRequest === handledExit.current) return;
    handledExit.current = exitRequest;
    void leave(() => onExit?.());
    // `leave` is recreated every render; only a new request should trigger it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exitRequest]);
  const [captured, setCaptured] = useState(false);
  // Infinite Mac's cross-origin frame hides keys from us (no Esc hold, Tab trapped), so Macs are mouse-only to enter.
  const keyboardHandoff = spec.engine.kind !== "infinite-mac";
  const restartNow = () =>
    setRestart({ id: spec.id, count: (restarted?.count ?? 0) + 1, at: performance.now() });

  const capture = (on: boolean) => {
    machineRef.current?.setInputCaptured(on);
    setCaptured(on);
  };

  const [seenBlocked, setSeenBlocked] = useState(false);
  if (inputBlocked !== seenBlocked) {
    // Adjusting state while rendering (not in an effect) avoids a frame that still says "input captured".
    setSeenBlocked(inputBlocked);
    if (inputBlocked) setCaptured(false);
  }
  useEffect(() => {
    if (inputBlocked) machineRef.current?.setInputCaptured(false);
  }, [inputBlocked]);

  // Hold Esc to release the keyboard. A tap still reaches the guest (Esc closes menus in every OS here).
  useEffect(() => {
    let timer: number | undefined;
    const down = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.repeat || timer !== undefined) return;
      timer = window.setTimeout(() => {
        machineRef.current?.setInputCaptured(false);
        setCaptured(false);
        timer = undefined;
      }, ESC_HOLD_MS);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      window.clearTimeout(timer);
      timer = undefined;
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, []);

  const fullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  return (
    <div className="stage" ref={stageRef} data-switching={switching || undefined}>
      <div className="stage-bar" role="toolbar" aria-label={`${spec.name} controls`}>
        <button type="button" onClick={() => void leave(onPrev)} aria-label="Previous era" disabled={saving}>
          ←
        </button>
        <span className="stage-name">
          {spec.name} <span className="stage-year">{spec.year}</span>
        </span>
        <button type="button" onClick={() => void leave(onNext)} aria-label="Next era" disabled={saving}>
          →
        </button>
        <details className="stage-tips">
          <summary>Things to try</summary>
          <div className="stage-tips-body">
            <TryList spec={spec} />
          </div>
        </details>
        <span className="stage-spacer" />
        <span className="stage-hint" aria-live="polite">
          {saving
            ? "Saving where you left off…"
            : notice
              ? notice
              : !keyboardHandoff
                ? "Click the screen to use it; click outside it to leave"
                : captured
                  ? "Hold Esc to release keyboard and mouse"
                  : "Click the screen, or press Enter on it, to use it"}
        </span>
        {captured && (
          <button type="button" onClick={() => capture(false)}>
            Release
          </button>
        )}
        <button type="button" onClick={restartNow}>
          Restart
        </button>
        <button type="button" onClick={fullscreen}>
          Full screen
        </button>
        <button type="button" className="stage-off" onClick={() => void leave(onPowerOff)} disabled={saving}>
          Power off
        </button>
      </div>
      {/* PCs: focusable so keyboard-only visitors can hand the machine the keyboard too (Tab to it, Enter). */}
      <div
        className="stage-screen crt"
        role={keyboardHandoff ? "application" : undefined}
        aria-label={keyboardHandoff ? `${spec.name} screen` : undefined}
        tabIndex={keyboardHandoff ? 0 : undefined}
        onPointerDown={() => capture(true)}
        onKeyDown={(e) => {
          if (
            !keyboardHandoff ||
            captured ||
            e.target !== e.currentTarget ||
            (e.key !== "Enter" && e.key !== " ")
          )
            return;
          // Stop here: otherwise v86's own window listener sees this key with input just enabled and types it.
          e.preventDefault();
          e.stopPropagation();
          capture(true);
        }}
      >
        <MachineView
          key={`${spec.id}:${bootNonce}`}
          spec={spec}
          userImage={userImage}
          userImageMedia={userImageMedia}
          state={state}
          startedAt={restarted ? restarted.at : startedAt}
          onRestart={restartNow}
          onMachine={(m) => {
            machineRef.current = m;
            if (!m) setCaptured(false);
          }}
        />
      </div>
    </div>
  );
}
