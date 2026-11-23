import { useEffect, useRef, useState } from "react";
import type { Machine, SystemSpec } from "../machines/types";
import { MachineView } from "./MachineView";

/** How long Esc must be held to release the keyboard and mouse (HANDBOOK 6.5). */
export const ESC_HOLD_MS = 800;

/**
 * A powered-on machine with its control bar: previous/next era, restart, full screen, release input,
 * power off. The bar sits above the screen (never on top of it) so it is always reachable.
 */
export function Stage({
  spec,
  userImage,
  switching,
  onPrev,
  onNext,
  onPowerOff,
}: {
  spec: SystemSpec;
  userImage?: File;
  switching: boolean;
  onPrev(): void;
  onNext(): void;
  onPowerOff(): void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const machineRef = useRef<Machine | undefined>(undefined);
  const [bootNonce, setBootNonce] = useState(0);
  const [captured, setCaptured] = useState(false);

  const capture = (on: boolean) => {
    machineRef.current?.setInputCaptured(on);
    setCaptured(on);
  };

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
        <button type="button" onClick={onPrev} aria-label="Previous era">
          ←
        </button>
        <span className="stage-name">
          {spec.name} <span className="stage-year">{spec.year}</span>
        </span>
        <button type="button" onClick={onNext} aria-label="Next era">
          →
        </button>
        <span className="stage-spacer" />
        <span className="stage-hint" aria-live="polite">
          {captured ? "Hold Esc to release keyboard and mouse" : "Click the screen to use it"}
        </span>
        {captured && (
          <button type="button" onClick={() => capture(false)}>
            Release
          </button>
        )}
        <button type="button" onClick={() => setBootNonce((n) => n + 1)}>
          Restart
        </button>
        <button type="button" onClick={fullscreen}>
          Full screen
        </button>
        <button type="button" className="stage-off" onClick={onPowerOff}>
          Power off
        </button>
      </div>
      <div className="stage-screen crt" onPointerDown={() => capture(true)}>
        <MachineView
          key={`${spec.id}:${bootNonce}`}
          spec={spec}
          userImage={userImage}
          onMachine={(m) => {
            machineRef.current = m;
            if (!m) setCaptured(false);
          }}
        />
      </div>
    </div>
  );
}
