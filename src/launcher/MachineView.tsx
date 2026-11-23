import { useEffect, useRef, useState } from "react";
import { createMachine, type Machine, type SystemSpec } from "../machines";

export type BootStatus =
  | { kind: "booting"; progress: number; label: string }
  | { kind: "running" }
  | { kind: "error"; message: string };

/**
 * Hosts one machine at a time. Boots on mount, destroys on unmount or when the system changes, so a
 * switch never leaves the previous emulator running (HANDBOOK 6.5, "Memory").
 */
export function MachineView({
  spec,
  userImage,
  onStatus,
  onMachine,
}: {
  spec: SystemSpec;
  userImage?: File;
  onStatus?(status: BootStatus): void;
  onMachine?(machine: Machine | undefined): void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<BootStatus>({ kind: "booting", progress: 0, label: "Powering on" });
  const onStatusRef = useRef(onStatus);
  const onMachineRef = useRef(onMachine);
  useEffect(() => {
    onStatusRef.current = onStatus;
    onMachineRef.current = onMachine;
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const machine = createMachine(spec);
    const abort = new AbortController();
    const report = (s: BootStatus) => {
      if (abort.signal.aborted) return;
      setStatus(s);
      onStatusRef.current?.(s);
    };
    report({ kind: "booting", progress: 0, label: "Powering on" });
    onMachineRef.current?.(machine);
    machine
      .boot({
        container: host,
        userImage,
        signal: abort.signal,
        onProgress: (progress, label) => report({ kind: "booting", progress, label }),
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
  }, [spec, userImage]);

  return (
    <div className="machine" data-status={status.kind}>
      <div ref={hostRef} className="machine-host" />
      {status.kind === "booting" && (
        <div className="machine-progress" role="status" aria-live="polite">
          <span>{status.label}</span>
          <progress max={1} value={status.progress} aria-label={`Booting ${spec.name}`} />
        </div>
      )}
      {status.kind === "error" && (
        <div className="machine-error" role="alert">
          <p>
            {spec.name} could not start: {status.message}
          </p>
        </div>
      )}
    </div>
  );
}
