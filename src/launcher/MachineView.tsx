import { useEffect, useRef, useState } from "react";
import { createMachine, type Machine, type SystemSpec } from "../machines";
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
  onMachine,
}: {
  spec: SystemSpec;
  userImage?: File;
  /** A saved state to resume instead of cold-booting (v86 only). */
  state?: ArrayBuffer;
  onMachine?(machine: Machine | undefined): void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<BootStatus>({ kind: "booting", progress: 0, label: "Powering on" });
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
