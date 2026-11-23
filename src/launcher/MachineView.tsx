import { useEffect, useRef, useState } from "react";
import { createMachine, type Machine, type SystemSpec } from "../machines";
import { BootTimeline, type BootEntry } from "../perf/boot-timeline";
import { debugFlag } from "./debug";
import { observeFit } from "./fit";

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
  state,
  startedAt,
  onMachine,
}: {
  spec: SystemSpec;
  userImage?: File;
  /** A saved state to resume instead of cold-booting (v86 only). */
  state?: ArrayBuffer;
  /** When the visitor clicked (performance.now()); the boot timeline counts from here. */
  startedAt?: number;
  onMachine?(machine: Machine | undefined): void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<BootStatus>({ kind: "booting", progress: 0, label: "Powering on" });
  const [phases, setPhases] = useState<readonly BootEntry[]>([]);
  const showPerf = debugFlag("perf");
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
    const report = (s: BootStatus) => {
      if (!abort.signal.aborted) setStatus(s);
    };
    report({ kind: "booting", progress: 0, label: "Powering on" });
    onMachineRef.current?.(machine);
    machine
      .boot({
        container: host,
        viewport: { width: box.clientWidth, height: box.clientHeight },
        userImage,
        state,
        signal: abort.signal,
        onProgress: (progress, label) => report({ kind: "booting", progress, label }),
        onPhase: (phase) => {
          timeline.mark(phase);
          if (!abort.signal.aborted) setPhases([...timeline.entries]);
        },
        onStop: (info) =>
          report(info.kind === "exited" ? { kind: "exited" } : { kind: "error", message: info.message }),
      })
      .then(() => report({ kind: "running" }))
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        report({ kind: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      abort.abort();
      onMachineRef.current?.(undefined);
      void machine.destroy();
    };
    // startedAt only labels the timeline; a new value must not reboot the machine.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, userImage, state]);

  return (
    <div className="machine" data-status={status.kind} ref={boxRef}>
      <div className="machine-fit" ref={fitRef}>
        <div ref={hostRef} className="machine-host" />
      </div>
      {status.kind === "booting" && (
        <div className="machine-progress" role="status" aria-live="polite">
          <span>{status.label}</span>
          <progress max={1} value={status.progress} aria-label={`Booting ${spec.name}`} />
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
