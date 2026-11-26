import { useEffect, useRef, useState } from "react";
import { createMachine, type Machine, type SystemSpec } from "../machines";
import { BootTimeline, type BootEntry } from "../perf/boot-timeline";
import { debugFlag, takeFreeze } from "./debug";
import { observeFit } from "./fit";
import {
  armWatchdog,
  sampleWatchdog,
  WATCHDOG_TIMING,
  WATCHDOG_TIMING_FAST,
  type WatchdogState,
} from "./watchdog";

export type BootStatus =
  | { kind: "booting"; progress: number; label: string }
  | { kind: "running" }
  | { kind: "exited" }
  | { kind: "error"; message: string };

/**
 * Hosts one machine. Boots on mount, destroys on unmount or when the system changes, so a switch never
 * leaves the previous emulator running (HANDBOOK 6.5, "Memory"). Remount with a new `key` to restart.
 */
export function MachineView({
  spec,
  userImage,
  userImageMedia,
  state,
  startedAt,
  onMachine,
  onRestart,
}: {
  spec: SystemSpec;
  userImage?: File;
  userImageMedia?: "hdd" | "cdrom";
  /** A saved state to resume instead of cold-booting (v86 only). */
  state?: ArrayBuffer;
  /** When the visitor clicked (performance.now()); the boot timeline counts from here. */
  startedAt?: number;
  onMachine?(machine: Machine | undefined): void;
  /** The visitor chose Restart on the "seems frozen" notice. */
  onRestart?(): void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<BootStatus>({ kind: "booting", progress: 0, label: "Powering on" });
  const [phases, setPhases] = useState<readonly BootEntry[]>([]);
  const showPerf = debugFlag("perf");
  const machineRef = useRef<Machine | undefined>(undefined);
  const [hidden, setHidden] = useState(() => document.visibilityState === "hidden");
  const [frozen, setFrozen] = useState(false);
  // Bumped by "Keep waiting" so the watchdog starts a fresh window.
  const [rearm, setRearm] = useState(0);
  const frozenRef = useRef<HTMLDivElement>(null);
  // A prompt that appears on its own would otherwise leave keyboard users on a control behind it.
  useEffect(() => {
    if (frozen) frozenRef.current?.focus();
  }, [frozen]);
  const onMachineRef = useRef(onMachine);
  useEffect(() => {
    onMachineRef.current = onMachine;
  });
  useEffect(() => {
    if (!boxRef.current || !fitRef.current) return;
    return observeFit(boxRef.current, fitRef.current);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    const box = boxRef.current;
    if (!host || !box) return;
    const machine = createMachine(spec);
    const timeline = new BootTimeline(spec.id, startedAt);
    const abort = new AbortController();
    let booted = false;
    const report = (s: BootStatus) => {
      if (!abort.signal.aborted) setStatus(s);
    };
    // Once running, a late progress report from an adapter must not put the boot screen back.
    const progress = (s: BootStatus) => {
      if (!booted) report(s);
    };
    report({ kind: "booting", progress: 0, label: "Powering on" });
    machineRef.current = machine;
    onMachineRef.current?.(machine);
    machine
      .boot({
        container: host,
        viewport: { width: box.clientWidth, height: box.clientHeight },
        userImage,
        userImageMedia,
        state,
        signal: abort.signal,
        onProgress: (p, label) => progress({ kind: "booting", progress: p, label }),
        onPhase: (phase) => {
          timeline.mark(phase);
          if (!abort.signal.aborted) setPhases([...timeline.entries]);
        },
        onStop: (info) =>
          report(info.kind === "exited" ? { kind: "exited" } : { kind: "error", message: info.message }),
      })
      .then(() => {
        booted = true;
        report({ kind: "running" });
        // Test hook: stop the emulator directly, so the UI still believes it is running.
        if (takeFreeze()) window.setTimeout(() => machine.pause(), 500);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        report({ kind: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      abort.abort();
      machineRef.current = undefined;
      onMachineRef.current?.(undefined);
      void machine.destroy();
    };
    // startedAt only labels the timeline; a new value must not reboot the machine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, userImage, userImageMedia, state]);

  // Background tabs: PCs burn CPU for nothing, so stop them. (The Infinite Mac embed pauses itself, see
  // buildEmbedUrl's auto_pause; pausing it from here too would race its own resume.)
  const pausable = spec.engine.kind === "v86";
  useEffect(() => {
    const onVisibility = () => setHidden(document.visibilityState === "hidden");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);
  // Only a running machine is paused, and only a machine WE paused is resumed. A machine still booting is
  // left alone (stopping v86 mid-download would stall the boot) and is paused once it reaches "running" if
  // the tab is still hidden by then. A stopped, exited or errored machine is never "running", so never resumed.
  const running = status.kind === "running";
  const paused = pausable && hidden && running;
  const weStopped = useRef(false);
  useEffect(() => {
    if (paused) {
      machineRef.current?.pause();
      weStopped.current = true;
    } else if (weStopped.current) {
      weStopped.current = false;
      if (running) machineRef.current?.resume();
    }
  }, [paused, running]);

  // Watchdog (roadmap 10.4): only while the guest should be executing.
  const watching = running && !paused && !hidden && !frozen;
  useEffect(() => {
    const machine = machineRef.current;
    if (!watching || !machine?.progressCounter) return;
    const timing = debugFlag("freeze") ? WATCHDOG_TIMING_FAST : WATCHDOG_TIMING;
    let state: WatchdogState = armWatchdog(performance.now());
    const timer = window.setInterval(() => {
      state = sampleWatchdog(state, machine.progressCounter?.() ?? 0, performance.now(), timing.stallMs);
      if (state.frozen) setFrozen(true);
    }, timing.sampleMs);
    return () => window.clearInterval(timer);
  }, [watching, rearm]);

  return (
    <div
      className="machine"
      data-status={status.kind}
      data-paused={paused || undefined}
      data-frozen={frozen || undefined}
      ref={boxRef}
    >
      <div className="machine-fit" ref={fitRef}>
        <div ref={hostRef} className="machine-host" />
      </div>
      {status.kind === "booting" && (
        <div className="machine-progress" role="status" aria-live="polite">
          <span>{status.label}</span>
          <progress max={1} value={status.progress} aria-label={`Booting ${spec.name}`} />
        </div>
      )}
      {paused && (
        <p className="machine-paused" role="status">
          Paused while this tab is in the background
        </p>
      )}
      {frozen && (
        <div className="machine-error" role="alert" tabIndex={-1} ref={frozenRef}>
          <p className="machine-error-title">This machine seems frozen.</p>
          <p>Nothing has run for a while. Restart it, or give it a little longer.</p>
          <div className="machine-error-actions">
            <button type="button" onClick={onRestart}>
              Restart
            </button>
            <button
              type="button"
              onClick={() => {
                setFrozen(false);
                setRearm((n) => n + 1);
              }}
            >
              Keep waiting
            </button>
          </div>
        </div>
      )}
      {showPerf && (
        <output className="perf-overlay" aria-label="Boot timeline">
          {phases.map((p) => (
            <span key={p.phase}>
              {p.phase} {Math.round(p.at)} ms
            </span>
          ))}
        </output>
      )}
      {status.kind === "exited" && (
        <div className="machine-error" role="status">
          <p className="machine-error-title">{spec.name} has shut down.</p>
          <p>Press Restart to turn it back on, or pick another era.</p>
        </div>
      )}
      {status.kind === "error" && (
        <div className="machine-error" role="alert">
          <p className="machine-error-title">{spec.name} could not start.</p>
          <p>{status.message}</p>
        </div>
      )}
    </div>
  );
}
